"""Populate or remove realistic demo catalog, box, partner, pantry, recipe, and meet-up data.

Idempotent: running it twice updates nothing unnecessarily and never duplicates rows.
Guarded: when DEBUG=False, --allow-production is required so a live database is never
seeded or cleared by accident.
"""
from datetime import time
from decimal import Decimal

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models.deletion import ProtectedError

from ingredients.models import Ingredient
from products.models import Assortment, AssortmentItem, BoxSize, Category, Partner, Product
from recipes.models import Recipe, RecipeIngredient
from shop.models import DeliveryTown, MeetupHours, MeetupPlace, ShopSettings

DEMO_CATEGORIES = [
    ('classic-donuts', 'Classic Donuts', 'Soft brioche rings dipped in everyday house glazes.', 1),
    ('specialty-donuts', 'Specialty Donuts', 'Small-batch cream and signature Filipino-inspired glazes.', 2),
    ('partner-treats', 'Partner Bakes', 'Freshly baked treats from our local kitchen friends.', 3),
]

DEMO_PARTNERS = [
    ('Kape Lokal Bakery', 'Small-batch muffins and brownies baked fresh in Lucena.', '0917 555 0101', 'Demo partner', 1),
    ("Tita Mely's Oven", 'Home-baked cakes and soft cookies from Tayabas.', '0917 555 0102', 'Demo partner', 2),
]

# (name, category_slug, price, featured, box_extra, description)
DEMO_DONUTS = [
    ('Classic Sugar Glazed', 'classic-donuts', '35.00', True, '0.00', 'Pillow-soft yeast donut with vanilla bean glaze.'),
    ('Strawberry Sprinkle', 'classic-donuts', '42.00', True, '0.00', 'Blush strawberry glaze topped with pastel sprinkles.'),
    ('Choco Ganache', 'classic-donuts', '42.00', True, '0.00', 'Rich dark chocolate dip with silky cocoa drizzle.'),
    ('Caramel Swirl', 'classic-donuts', '42.00', False, '0.00', 'Warm buttery caramel glaze with toasted sugar notes.'),
    ('Ube Cream', 'specialty-donuts', '52.00', True, '5.00', 'Velvety halaya ube glaze with sweet cream finish.'),
    ('Matcha White Choco', 'specialty-donuts', '55.00', True, '8.00', 'Earthy Uji matcha dip finished with white chocolate.'),
    ('Blueberry Cream Cheese', 'specialty-donuts', '55.00', False, '8.00', 'Tangy cream cheese glaze dotted with blueberry compote.'),
    ('Salted Caramel Crunch', 'specialty-donuts', '50.00', False, '5.00', 'Sea-salt caramel glaze with crisp praline bits.'),
]

# (name, partner_name, price, payout, shape, description)
DEMO_PARTNER_ITEMS = [
    ('Banana Walnut Muffin', 'Kape Lokal Bakery', '65.00', '50.00', 'muffin', 'Moist spiced banana muffin crowned with toasted walnuts.'),
    ('Fudge Walnut Brownie', 'Kape Lokal Bakery', '70.00', '55.00', 'brownie', 'Crinkly-top dark chocolate brownie square.'),
    ('Blueberry Cheesecake Slice', "Tita Mely's Oven", '125.00', '100.00', 'cake_slice', 'Creamy baked cheesecake slice with blueberry topping.'),
    ('Choco Chip Cookie', "Tita Mely's Oven", '55.00', '42.00', 'cookie', 'Brown-butter soft cookie loaded with dark chocolate chunks.'),
]

DEMO_BOX_SIZES = [
    (8, '280.00', 2),
    (12, '400.00', 3),
    (24, '760.00', 4),
]

DEMO_ASSORTMENTS = [
    ('Classic Eight', 8, 'Half sugar glazed, half strawberry sprinkle — ready to share.', 1, [
        ('Classic Sugar Glazed', 4),
        ('Strawberry Sprinkle', 4),
    ]),
    ('Pâtisserie Dozen', 12, 'Our three best-selling glazes packed evenly in a box of 12.', 2, [
        ('Classic Sugar Glazed', 4),
        ('Strawberry Sprinkle', 4),
        ('Ube Cream', 4),
    ]),
    ('Barkada Box of 24', 24, 'Four crowd favourites for offices, birthdays, and family meriendas.', 3, [
        ('Classic Sugar Glazed', 6),
        ('Strawberry Sprinkle', 6),
        ('Choco Ganache', 6),
        ('Matcha White Choco', 6),
    ]),
]

# (name, unit, quantity, minimum_stock, cost_per_unit, category, supplier)
DEMO_INGREDIENTS = [
    ('Bread Flour', 'kg', '25', '5', '72.00', 'flour_grains', 'Lucena Baking Supply'),
    ('White Sugar', 'kg', '12', '3', '85.00', 'sweeteners', 'Lucena Baking Supply'),
    ('Fresh Milk', 'l', '10', '3', '98.00', 'dairy', 'Quezon Dairy Co.'),
    ('Unsalted Butter', 'kg', '4', '1.5', '420.00', 'dairy', 'Quezon Dairy Co.'),
    ('Strawberry Glaze', 'kg', '3', '1', '260.00', 'flavorings', 'Manila Pastry Depot'),
    ('Dark Chocolate Compound', 'kg', '3.5', '1', '310.00', 'flavorings', 'Manila Pastry Depot'),
    ('Ube Halaya Paste', 'kg', '0.8', '1.5', '290.00', 'flavorings', 'Tayabas Delicacies'),
    ('Uji Matcha Powder', 'g', '350', '100', '4.50', 'flavorings', 'Manila Pastry Depot'),
]

# Batch yield = 12 donuts per recipe.
BASE_BATCH = [
    ('Bread Flour', '0.60'),
    ('White Sugar', '0.15'),
    ('Fresh Milk', '0.30'),
    ('Unsalted Butter', '0.10'),
]

EXTRA_BATCH = {
    'Strawberry Sprinkle': [('Strawberry Glaze', '0.20')],
    'Choco Ganache': [('Dark Chocolate Compound', '0.22')],
    'Caramel Swirl': [('White Sugar', '0.25')],
    'Ube Cream': [('Ube Halaya Paste', '0.25')],
    'Matcha White Choco': [('Uji Matcha Powder', '24.00')],
    'Blueberry Cream Cheese': [('Strawberry Glaze', '0.18')],
    'Salted Caramel Crunch': [('White Sugar', '0.25')],
}

DEMO_TOWN_FEES = {
    'Lucena City': Decimal('40.00'),
    'Tayabas': Decimal('60.00'),
    'Sariaya': Decimal('70.00'),
}

DEMO_MEETUP_PLACES = [
    (
        'SM City Lucena, main entrance',
        'Look for our pink pâtisserie box near the main drop-off.',
        1,
        {2: (time(14, 0), time(17, 0)), 5: (time(14, 0), time(17, 0)), 6: (time(14, 0), time(17, 0))},
    ),
    (
        'Lucena Perez Park, fountain side',
        'We wait by the south bench facing the fountain.',
        2,
        {4: (time(15, 0), time(18, 0)), 5: (time(15, 0), time(18, 0)), 6: (time(15, 0), time(18, 0))},
    ),
]


class Command(BaseCommand):
    help = "Seed realistic demo data for Rowszein's Delight (or remove it with --clear-demo)."

    def add_arguments(self, parser):
        parser.add_argument(
            '--allow-production',
            action='store_true',
            help='Required when DEBUG=False so a live database is never seeded or cleared accidentally.',
        )
        parser.add_argument(
            '--clear-demo',
            action='store_true',
            help='Remove only the named demo records created by this command (skips rows referenced by real sales/orders).',
        )

    def handle(self, *args, **options):
        if not settings.DEBUG and not options['allow_production']:
            raise CommandError('Refusing to modify data when DEBUG=False. Re-run with --allow-production to proceed.')

        if options['clear_demo']:
            self._clear_demo()
        else:
            self._seed_demo()

    @transaction.atomic
    def _seed_demo(self):
        categories = {}
        for slug, name, description, order in DEMO_CATEGORIES:
            cat, _ = Category.objects.get_or_create(
                slug=slug,
                defaults={'name': name, 'description': description, 'sort_order': order, 'is_active': True},
            )
            categories[slug] = cat

        partners = {}
        for name, blurb, contact, notes, order in DEMO_PARTNERS:
            partner, _ = Partner.objects.get_or_create(
                name=name,
                defaults={'blurb': blurb, 'contact': contact, 'notes': notes, 'sort_order': order, 'is_active': True},
            )
            partners[name] = partner

        products = {}
        for name, slug, price, featured, box_extra, description in DEMO_DONUTS:
            product, _ = Product.objects.get_or_create(
                name=name,
                defaults={
                    'category': categories[slug],
                    'price': Decimal(price),
                    'is_featured': featured,
                    'box_extra': Decimal(box_extra),
                    'description': description,
                    'is_available': True,
                    'shape': 'donut',
                },
            )
            products[name] = product

        for name, partner_name, price, payout, shape, description in DEMO_PARTNER_ITEMS:
            product, _ = Product.objects.get_or_create(
                name=name,
                defaults={
                    'category': categories['partner-treats'],
                    'partner': partners[partner_name],
                    'price': Decimal(price),
                    'partner_payout': Decimal(payout),
                    'shape': shape,
                    'description': description,
                    'is_available': True,
                },
            )
            products[name] = product

        sizes = {}
        for size_num, price, max_flavors in DEMO_BOX_SIZES:
            box_size, _ = BoxSize.objects.get_or_create(
                size=size_num,
                defaults={'price': Decimal(price), 'max_flavors': max_flavors, 'is_available': True},
            )
            sizes[size_num] = box_size

        for name, size_num, description, order, lines in DEMO_ASSORTMENTS:
            assortment, created = Assortment.objects.get_or_create(
                name=name,
                defaults={
                    'box_size': sizes[size_num],
                    'description': description,
                    'sort_order': order,
                    'is_available': True,
                },
            )
            if created or not assortment.items.exists():
                for product_name, qty in lines:
                    AssortmentItem.objects.get_or_create(
                        assortment=assortment,
                        product=products[product_name],
                        defaults={'quantity': qty},
                    )

        ingredients = {}
        for name, unit, qty, minimum, cost, cat, supplier in DEMO_INGREDIENTS:
            ingredient, _ = Ingredient.objects.get_or_create(
                name=name,
                defaults={
                    'unit': unit,
                    'quantity': Decimal(qty),
                    'minimum_stock': Decimal(minimum),
                    'cost_per_unit': Decimal(cost),
                    'category': cat,
                    'supplier': supplier,
                },
            )
            ingredients[name] = ingredient

        for name, *_ in DEMO_DONUTS:
            product = products[name]
            recipe, created = Recipe.objects.get_or_create(
                product=product,
                defaults={'yield_quantity': 12, 'notes': 'Standard 12-donut demo batch.'},
            )
            if created or not recipe.recipe_ingredients.exists():
                merged = {ing_name: Decimal(amount) for ing_name, amount in BASE_BATCH}
                for ing_name, amount in EXTRA_BATCH.get(name, []):
                    merged[ing_name] = Decimal(amount)
                for ing_name, amount in merged.items():
                    RecipeIngredient.objects.get_or_create(
                        recipe=recipe,
                        ingredient=ingredients[ing_name],
                        defaults={'quantity': amount},
                    )

        # Shop settings defaults (keep owner edits if already configured).
        shop_settings = ShopSettings.load()
        if not shop_settings.payment_methods:
            shop_settings.payment_methods = ['gcash', 'maya', 'cod']
            shop_settings.save(update_fields=['payment_methods', 'updated_at'])

        for town_name, fee in DEMO_TOWN_FEES.items():
            DeliveryTown.objects.filter(name=town_name, fee__isnull=True).update(fee=fee)

        for place_name, note, position, schedule in DEMO_MEETUP_PLACES:
            place, created = MeetupPlace.objects.get_or_create(
                name=place_name,
                defaults={'note': note, 'position': position, 'is_active': True},
            )
            if created or not place.hours.exists():
                for weekday in range(7):
                    opens, closes = schedule.get(weekday, (None, None))
                    MeetupHours.objects.get_or_create(
                        place=place,
                        weekday=weekday,
                        defaults={'is_open': weekday in schedule, 'opens': opens, 'closes': closes},
                    )

        self.stdout.write(self.style.SUCCESS(
            f'Demo data ready: {len(DEMO_DONUTS)} donuts, {len(DEMO_PARTNER_ITEMS)} partner treats, '
            f'{len(DEMO_BOX_SIZES)} box sizes, {len(DEMO_ASSORTMENTS)} ready-made boxes, '
            f'{len(DEMO_INGREDIENTS)} ingredients, {len(DEMO_DONUTS)} recipes, {len(DEMO_MEETUP_PLACES)} meet-up spots.'
        ))

    def _safe_delete(self, queryset, label):
        removed = 0
        kept = 0
        for obj in queryset:
            try:
                with transaction.atomic():
                    obj.delete()
                removed += 1
            except ProtectedError:
                kept += 1
        return f'{label}: {removed} removed' + (f' ({kept} kept due to history)' if kept else '')

    def _clear_demo(self):
        donut_names = [row[0] for row in DEMO_DONUTS]
        partner_item_names = [row[0] for row in DEMO_PARTNER_ITEMS]
        all_product_names = donut_names + partner_item_names
        results = [
            self._safe_delete(Assortment.objects.filter(name__in=[r[0] for r in DEMO_ASSORTMENTS]), 'assortments'),
            self._safe_delete(Recipe.objects.filter(product__name__in=donut_names), 'recipes'),
            self._safe_delete(Product.objects.filter(name__in=all_product_names), 'products'),
            self._safe_delete(BoxSize.objects.filter(size__in=[r[0] for r in DEMO_BOX_SIZES]), 'box sizes'),
            self._safe_delete(Partner.objects.filter(name__in=[r[0] for r in DEMO_PARTNERS]), 'partners'),
            self._safe_delete(Category.objects.filter(slug__in=[r[0] for r in DEMO_CATEGORIES]), 'categories'),
            self._safe_delete(
                Ingredient.objects.filter(name__in=[r[0] for r in DEMO_INGREDIENTS], ledger_started_at__isnull=True),
                'ingredients',
            ),
            self._safe_delete(MeetupPlace.objects.filter(name__in=[r[0] for r in DEMO_MEETUP_PLACES]), 'meet-up spots'),
        ]
        self.stdout.write(self.style.SUCCESS('Cleared demo data — ' + '; '.join(results) + '.'))
