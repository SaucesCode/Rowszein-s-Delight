import assert from 'node:assert/strict';
import {
  allowedDeliveryDates, allowedMeetupDates, checkoutErrors, checkoutFieldError, deliveryDayLabel, displayPhone, lastOrder, meetupTimes, normalisePhone,
  offerablePlaces, orderPayload, PHONE_MESSAGE, rememberLastOrder,
} from '../../frontend/src/lib/orderCheckout.ts';
import {
  extractPhSubscriber, formatPhSubscriber, isValidPhMobile, toLockedPhValue,
} from '../../frontend/src/lib/phone.ts';

const week = (closed = []) => Array.from({length: 7}, (_, weekday) =>
  ({weekday, is_open: !closed.includes(weekday), opens: closed.includes(weekday) ? null : '09:00', closes: closed.includes(weekday) ? null : '18:00'}));
const settings = (changes = {}) => ({
  messenger_url: 'https://m.me/rowszeinsdelight', facebook_url: '', email: '', phone: '', notice: '', orders_paused: false,
  pause_message: '', lead_days: 1, order_cutoff: null, payment_methods: [], hours: [],
  towns: [{id: 1, name: 'Lucena City', fee: null}], days_off: [], meetup_places: [], ...changes,
});
// Monday 16 Nov 2026 in Manila (UTC+8).
const manila = (day, hour, minute = 0) => new Date(Date.UTC(2026, 10, day, hour - 8, minute));

const tests = [];
tests.push(['the earliest day is today plus the lead time, in Manila', () => {
  assert.equal(allowedDeliveryDates(settings(), manila(16, 10))[0], '2026-11-17');
  assert.equal(allowedDeliveryDates(settings({lead_days: 0}), manila(16, 10))[0], '2026-11-16');
}]);
tests.push(['after the cutoff the earliest day moves by one', () => {
  const s = settings({order_cutoff: '15:00'});
  assert.equal(allowedDeliveryDates(s, manila(16, 14, 59))[0], '2026-11-17');
  assert.equal(allowedDeliveryDates(s, manila(16, 15, 1))[0], '2026-11-18');
}]);
tests.push(['a phone set to another time zone still uses the Manila date', () => {
  // 23:30 UTC on Nov 16 is already 07:30 on Nov 17 in Manila.
  assert.equal(allowedDeliveryDates(settings(), new Date(Date.UTC(2026, 10, 16, 23, 30)))[0], '2026-11-18');
}]);
tests.push(['days off and closed weekdays are skipped; hidden hours allow every weekday', () => {
  const offs = settings({days_off: [{starts: '2026-11-18', ends: '2026-11-19', note: ''}]});
  assert.deepEqual(allowedDeliveryDates(offs, manila(16, 10), 3), ['2026-11-17', '2026-11-20', '2026-11-21']);
  const closedWednesday = settings({hours: week([2])});
  assert.deepEqual(allowedDeliveryDates(closedWednesday, manila(16, 10), 2), ['2026-11-17', '2026-11-19']);
  assert.deepEqual(allowedDeliveryDates(settings(), manila(16, 10), 3), ['2026-11-17', '2026-11-18', '2026-11-19']);
}]);
tests.push(['never more than thirty days past the earliest day', () => {
  const all = allowedDeliveryDates(settings(), manila(16, 10), 100);
  assert.equal(all.length, 31);
  assert.equal(all.at(-1), '2026-12-17');
}]);
tests.push(['delivery days read naturally', () => {
  assert.equal(deliveryDayLabel('2026-11-18'), 'Wed, Nov 18');
  assert.equal(deliveryDayLabel('2027-01-01'), 'Fri, Jan 1');
}]);
tests.push(['mobile numbers are normalised like the server does', () => {
  assert.equal(normalisePhone('0917 123 4567'), '+639171234567');
  assert.equal(normalisePhone('+63 917 123 4567'), '+639171234567');
  assert.equal(normalisePhone('639171234567'), '+639171234567');
  assert.equal(normalisePhone('12345'), null);
  assert.equal(normalisePhone(''), null);
}]);
tests.push(['stored numbers read the way people write them', () => {
  assert.equal(displayPhone('+639171234567'), '0917 123 4567');
  assert.equal(displayPhone('0917 123 4567'), '0917 123 4567');
  assert.equal(displayPhone(''), '');
}]);
tests.push(['locked +63 phone helpers strip non-digits, normalize 09/63 prefixes, and cap at 11-digit PH mobile length', () => {
  assert.equal(extractPhSubscriber('0917 123 4567'), '9171234567');
  assert.equal(extractPhSubscriber('09171234567899'), '9171234567');
  assert.equal(extractPhSubscriber('+63 917-123-4567'), '9171234567');
  assert.equal(extractPhSubscriber('abc917def1234567xyz'), '9171234567');
  assert.equal(formatPhSubscriber('9171234567'), '917 123 4567');
  assert.equal(toLockedPhValue('09171234567'), '+639171234567');
  assert.equal(toLockedPhValue(''), '');
  assert.equal(isValidPhMobile('09171234567'), true);
  assert.equal(isValidPhMobile('+639171234567'), true);
  assert.equal(isValidPhMobile('+63917123456'), false);
  assert.equal(isValidPhMobile('+638171234567'), false);
}]);
tests.push(['the form explains each problem next to its field', () => {
  const form = {fulfilment: 'delivery', meetup_place: '', meetup_time: '', customer_name: '', phone: '123', town: '', address: '<b>', delivery_date: '2026-11-16', payment_method: '', note: 'x'.repeat(301)};
  const errors = checkoutErrors(form, settings({payment_methods: ['gcash']}), manila(16, 10));
  assert.deepEqual(errors, {
    customer_name: 'Enter your name.',
    phone: PHONE_MESSAGE,
    town: 'Pick your town.',
    address: 'Leave out the < and > characters.',
    delivery_date: 'Pick a delivery day.',
    payment_method: "Pick how you'd like to pay.",
    note: 'Keep the note under 300 characters.',
  });
  assert.equal(checkoutFieldError('customer_name', {...form, customer_name: 'A'}, settings(), manila(16, 10)), 'Enter at least 2 characters for your name.');
  assert.equal(checkoutFieldError('customer_name', {...form, customer_name: '1234'}, settings(), manila(16, 10)), 'Enter a valid name using letters.');
  assert.equal(checkoutFieldError('address', {...form, address: '123'}, settings(), manila(16, 10)), 'Add a bit more detail — street, barangay, and a landmark.');
  const good = {fulfilment: 'delivery', meetup_place: '', meetup_time: '', customer_name: 'Ana Cruz', phone: '0917 123 4567', town: '1', address: '12 Rizal St', delivery_date: '2026-11-18', payment_method: '', note: ''};
  assert.deepEqual(checkoutErrors(good, settings(), manila(16, 10)), {});
}]);
tests.push(['the order sends products and boxes, never prices', () => {
  const cart = [{product_id: 3, name: 'Glazed', price: 35, image_url: null, quantity: 2}];
  const donut = (product_id) => ({product_id, name: 'x', image_url: null, box_extra: 0});
  const boxes = [
    {key: 'a', name: 'Box of 6', size: 6, boxPrice: 215, donuts: [donut(3), donut(3), donut(3), donut(5), donut(5), donut(5)]},
    {key: 'b', name: 'Classic six', size: 6, boxPrice: 200, donuts: [], assortmentId: 4},
  ];
  const form = {fulfilment: 'delivery', meetup_place: '', meetup_time: '', customer_name: ' Ana Cruz ', phone: '0917 123 4567', town: '1', address: '12 Rizal St', delivery_date: '2026-11-18', payment_method: 'cod', note: ''};
  const payload = orderPayload(cart, boxes, [{id: 9, size: 6}], form, 'key-12345678');
  assert.deepEqual(payload, {
    client_key: 'key-12345678', customer_name: 'Ana Cruz', phone: '+639171234567', address: '12 Rizal St', note: '',
    town: 1, delivery_date: '2026-11-18', payment_method: 'cod', website: '', fulfilment: 'delivery', meetup_place: null, meetup_time: null,
    items: [{product: 3, quantity: 2}],
    boxes: [{box_size: 9, contents: [{product: 3, quantity: 3}, {product: 5, quantity: 3}]}, {assortment: 4}],
  });
  assert.equal(JSON.stringify(payload).includes('price'), false);
}]);
tests.push(['the last order is remembered, and missing storage is harmless', () => {
  const store = new Map();
  globalThis.localStorage = {getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k)};
  rememberLastOrder({number: 'RD-261116-ABCD', token: 'tok'});
  assert.deepEqual(lastOrder(), {number: 'RD-261116-ABCD', token: 'tok'});
  globalThis.localStorage = {getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }};
  assert.equal(lastOrder(), null);
  rememberLastOrder({number: 'x', token: 'y'});
  delete globalThis.localStorage;
  assert.equal(lastOrder(), null);
}]);

// A place open Saturday 2–5 PM and Wednesday 10 AM–12 PM.
const day = (weekday, opens, closes) => ({weekday, is_open: opens !== null, opens, closes});
const spot = {id: 7, name: 'SM City Lucena, main entrance', note: 'Look for the pink box',
  hours: Array.from({length: 7}, (_, weekday) => weekday === 5 ? day(5, '14:00', '17:00') : weekday === 2 ? day(2, '10:00', '12:00') : day(weekday, null, null))};
tests.push(['meet-up times step every 30 minutes up to half an hour before closing', () => {
  assert.deepEqual(meetupTimes(spot, '2026-11-21', manila(16, 10)), ['14:00', '14:30', '15:00', '15:30', '16:00', '16:30']);
  assert.deepEqual(meetupTimes(spot, '2026-11-19', manila(16, 10)), []);
}]);
tests.push(['today only offers times at least an hour away, in Manila time', () => {
  assert.deepEqual(meetupTimes(spot, '2026-11-18', manila(18, 10, 20)), ['11:30']);
  assert.deepEqual(meetupTimes(spot, '2026-11-18', manila(18, 11, 10)), []);
  // 02:20 UTC is 10:20 in Manila.
  assert.deepEqual(meetupTimes(spot, '2026-11-18', new Date(Date.UTC(2026, 10, 18, 2, 20))), ['11:30']);
}]);
tests.push(['meet-up days need a time left and follow the shop rules', () => {
  assert.deepEqual(allowedMeetupDates(settings({meetup_places: [spot]}), spot, manila(16, 10), 3), ['2026-11-18', '2026-11-21', '2026-11-25']);
  const sameDay = settings({lead_days: 0, meetup_places: [spot]});
  assert.equal(allowedMeetupDates(sameDay, spot, manila(18, 11, 10))[0], '2026-11-21');
  const off = settings({meetup_places: [spot], days_off: [{starts: '2026-11-21', ends: '2026-11-21', note: ''}]});
  assert.deepEqual(allowedMeetupDates(off, spot, manila(16, 10), 2), ['2026-11-18', '2026-11-25']);
}]);
tests.push(['places with no day left are not offered', () => {
  const closed = {...spot, id: 8, hours: Array.from({length: 7}, (_, weekday) => day(weekday, null, null))};
  assert.deepEqual(offerablePlaces(settings({meetup_places: [spot, closed]}), manila(16, 10)).map(p => p.id), [7]);
}]);
tests.push(['meet-up checks and payload', () => {
  const s = settings({meetup_places: [spot]});
  const base = {fulfilment: 'meetup', customer_name: 'Ana Cruz', phone: '0917 123 4567', town: '', address: '', payment_method: '', note: ''};
  assert.deepEqual(checkoutErrors({...base, meetup_place: '', delivery_date: '', meetup_time: ''}, s, manila(16, 10)),
    {meetup_place: 'Pick where to meet.', delivery_date: 'Pick a day.', meetup_time: 'Pick a time.'});
  assert.deepEqual(checkoutErrors({...base, meetup_place: '7', delivery_date: '2026-11-21', meetup_time: '17:00'}, s, manila(16, 10)),
    {meetup_time: 'Pick a time.'});
  const good = {...base, meetup_place: '7', delivery_date: '2026-11-21', meetup_time: '15:00', town: '1', address: 'ignored'};
  assert.deepEqual(checkoutErrors(good, s, manila(16, 10)), {});
  const payload = orderPayload([{product_id: 3, name: 'Glazed', price: 35, image_url: null, quantity: 1}], [], [], good, 'key-abcdefgh');
  assert.equal(payload.fulfilment, 'meetup');
  assert.equal(payload.meetup_place, 7);
  assert.equal(payload.meetup_time, '15:00');
  assert.equal(payload.town, null);
  assert.equal(payload.address, '');
}]);

for (const [name, test] of tests) { test(); console.log('PASS: ' + name); }
console.log(JSON.stringify({tests: tests.length, failures: 0, database_access: false}, null, 2));
