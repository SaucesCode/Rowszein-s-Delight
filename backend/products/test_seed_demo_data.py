from io import StringIO

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings

from ingredients.models import Ingredient
from products.boxes import shop_assortments, shop_box_sizes
from products.models import Assortment, BoxSize, Category, Partner, Product
from recipes.models import Recipe
from shop.models import MeetupPlace


class SeedDemoDataCommandTests(TestCase):
    @override_settings(DEBUG=False)
    def test_refuses_in_production_without_flag(self):
        with self.assertRaises(CommandError):
            call_command('seed_demo_data')

    @override_settings(DEBUG=False)
    def test_seeds_idempotently_and_clears_cleanly(self):
        out = StringIO()
        call_command('seed_demo_data', '--allow-production', stdout=out)
        self.assertIn('8 donuts', out.getvalue())

        # Running twice is idempotent and does not duplicate records.
        call_command('seed_demo_data', '--allow-production', stdout=StringIO())
        self.assertEqual(Product.objects.filter(partner__isnull=True).count(), 8)
        self.assertEqual(Product.objects.filter(partner__isnull=False).count(), 4)
        self.assertEqual(Partner.objects.count(), 2)
        self.assertEqual(BoxSize.objects.count(), 3)
        self.assertEqual(Assortment.objects.count(), 3)
        self.assertEqual(Ingredient.objects.count(), 8)
        self.assertEqual(Recipe.objects.count(), 8)
        self.assertEqual(MeetupPlace.objects.count(), 2)

        # Every seeded box size and ready-made assortment is valid for the live shop.
        self.assertEqual(len(shop_box_sizes()), 3)
        self.assertEqual(len(shop_assortments()), 3)

        # Clearing demo records leaves unrelated non-demo records intact.
        custom_cat = Category.objects.create(slug='real-house', name='Real House')
        custom_donut = Product.objects.create(name='Custom Donut', price='45.00', category=custom_cat)

        clear_out = StringIO()
        call_command('seed_demo_data', '--clear-demo', '--allow-production', stdout=clear_out)
        self.assertIn('products: 12 removed', clear_out.getvalue())
        self.assertTrue(Product.objects.filter(pk=custom_donut.pk).exists())
        self.assertEqual(Assortment.objects.count(), 0)
        self.assertEqual(MeetupPlace.objects.count(), 0)
