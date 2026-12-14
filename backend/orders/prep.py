"""Daily baking and packing prep sheet built from confirmed online orders for one delivery/meet-up day."""
from collections import Counter
from datetime import date

from .models import OnlineOrder
from .serializers import _money, fulfilment_line


def prep_sheet(target_date: date) -> dict:
    """Aggregate donuts to bake, partner treats to collect, boxes to pack, and orders for `target_date`."""
    day_orders = list(OnlineOrder.objects.filter(delivery_date=target_date).select_related('sale'))
    waiting_count = sum(1 for order in day_orders if order.status == 'waiting')
    confirmed = [order for order in day_orders if order.shown_status == 'confirmed']

    donuts: dict[int, dict] = {}
    partner_items: dict[tuple[str, int], dict] = {}
    box_counts: Counter[tuple[str, int]] = Counter()
    delivery_count = 0
    meetup_count = 0

    for order in confirmed:
        if order.fulfilment == 'meetup':
            meetup_count += 1
        else:
            delivery_count += 1

        for line in order.items:
            qty = int(line['quantity'])
            if line.get('partner'):
                key = (line['partner'], int(line['product']))
                entry = partner_items.setdefault(key, {
                    'partner': line['partner'],
                    'product': int(line['product']),
                    'name': line['name'],
                    'total_quantity': 0,
                })
                entry['total_quantity'] += qty
            else:
                pid = int(line['product'])
                entry = donuts.setdefault(pid, {
                    'product': pid,
                    'name': line['name'],
                    'total_quantity': 0,
                    'singles': 0,
                    'in_boxes': 0,
                })
                entry['total_quantity'] += qty
                entry['singles'] += qty

        for box in order.boxes:
            box_counts[(box['name'], int(box['size']))] += 1
            for content in box.get('contents', []):
                pid = int(content['product'])
                qty = int(content['quantity'])
                entry = donuts.setdefault(pid, {
                    'product': pid,
                    'name': content['product_name'],
                    'total_quantity': 0,
                    'singles': 0,
                    'in_boxes': 0,
                })
                entry['total_quantity'] += qty
                entry['in_boxes'] += qty

    confirmed.sort(key=lambda o: (
        0 if o.fulfilment == 'meetup' else 1,
        o.meetup_time.strftime('%H:%M') if o.meetup_time else '99:99',
        o.town_name.casefold(),
        o.number,
    ))

    packing_orders = [
        {
            'id': order.pk,
            'number': order.number,
            'customer_name': order.customer_name,
            'fulfilment': order.fulfilment,
            'fulfilment_line': fulfilment_line(order),
            'town_name': order.town_name,
            'meetup_place_name': order.meetup_place_name,
            'meetup_time': order.meetup_time.strftime('%H:%M') if order.meetup_time else None,
            'note': order.note,
            'item_count': sum(int(line['quantity']) for line in order.items),
            'box_count': len(order.boxes),
            'total': _money(order.total),
        }
        for order in confirmed
    ]

    return {
        'date': target_date.isoformat(),
        'confirmed_count': len(confirmed),
        'waiting_count': waiting_count,
        'delivery_count': delivery_count,
        'meetup_count': meetup_count,
        'donuts': sorted(donuts.values(), key=lambda row: (-row['total_quantity'], row['name'].casefold())),
        'partner_items': sorted(partner_items.values(), key=lambda row: (row['partner'].casefold(), row['name'].casefold())),
        'boxes': [
            {'name': name, 'size': size, 'count': count}
            for (name, size), count in sorted(box_counts.items(), key=lambda item: (item[0][1], item[0][0].casefold()))
        ],
        'orders': packing_orders,
    }
