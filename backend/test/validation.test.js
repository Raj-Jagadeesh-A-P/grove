import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRsvpNotification,
  summarizeFoodPreferences,
  rsvpInputSchema,
} from '../src/validation.js';

test('buildRsvpNotification handles cancellation with reason', () => {
  const notif = buildRsvpNotification({
    previousStatus: 'accepted',
    newStatus: 'cancelled',
    guestName: 'Asha',
    partyTitle: 'Rooftop Dinner',
    reason: 'Caught a cold',
  });
  assert.equal(notif.type, 'rsvp_cancelled');
  assert.match(notif.title, /Asha cancelled/);
  assert.match(notif.message, /Caught a cold/);
});

test('buildRsvpNotification handles initial acceptance without reason', () => {
  const notif = buildRsvpNotification({
    previousStatus: null,
    newStatus: 'accepted',
    guestName: 'Vikram',
    partyTitle: 'Game Night',
    reason: '',
  });
  assert.equal(notif.type, 'rsvp_received');
  assert.match(notif.message, /accepted/);
  assert.doesNotMatch(notif.message, /Reason:/);
});

test('summarizeFoodPreferences groups allergies, dislikes, likes, and dietary tags', () => {
  const summary = summarizeFoodPreferences([
    { pref_type: 'allergy', item: 'Peanuts', guest_name: 'Asha' },
    { pref_type: 'allergy', item: 'peanuts', guest_name: 'Rohan' },
    { pref_type: 'dislike', item: 'Mushrooms', guest_name: 'Meera' },
    { pref_type: 'like', item: 'Pizza', guest_name: 'Vikram' },
    { pref_type: 'dietary', item: 'Vegan', guest_name: 'Asha' },
  ]);
  assert.equal(summary.allergies.length, 1);
  assert.equal(summary.allergies[0].count, 2);
  assert.deepEqual(summary.allergies[0].guests, ['Asha', 'Rohan']);
  assert.equal(summary.dislikes[0].item, 'Mushrooms');
  assert.equal(summary.likes[0].item, 'Pizza');
  assert.equal(summary.dietary[0].item, 'Vegan');
});

test('rsvpInputSchema enforces valid statuses and plusOnes bounds', () => {
  assert.equal(rsvpInputSchema.safeParse({ status: 'accepted', plusOnes: 2 }).success, true);
  assert.equal(rsvpInputSchema.safeParse({ status: 'maybe' }).success, false);
  assert.equal(rsvpInputSchema.safeParse({ status: 'accepted', plusOnes: 99 }).success, false);
});
