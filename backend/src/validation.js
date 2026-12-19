import { z } from 'zod';

export const rsvpInputSchema = z.object({
  guestName: z.string().trim().min(1).max(120).optional(),
  guestEmail: z.string().trim().email().max(200).optional().or(z.literal('')),
  status: z.enum(['accepted', 'declined', 'cancelled']),
  reason: z.string().trim().max(500).optional().or(z.literal('')),
  plusOnes: z.coerce.number().int().min(0).max(10).default(0),
});

export const partyInputSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(4000).default(''),
  startsAt: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid start date/time'),
  endsAt: z
    .string()
    .refine((v) => !v || !Number.isNaN(Date.parse(v)), 'Invalid end date/time')
    .optional()
    .nullable(),
  venueName: z.string().trim().min(1).max(200),
  venueAddress: z.string().trim().min(1).max(400),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  isPublic: z.boolean().default(false),
  dressCode: z.string().trim().max(120).optional().nullable(),
});

export const invitationInputSchema = z.object({
  recipientName: z.string().trim().min(1).max(120),
  recipientEmail: z.string().trim().email().max(200).optional().or(z.literal('')),
  recipientPhone: z.string().trim().max(40).optional().or(z.literal('')),
  personalizedMessage: z.string().trim().max(1000).default(''),
  expiresAt: z
    .string()
    .refine((v) => !v || !Number.isNaN(Date.parse(v)), 'Invalid expiration date')
    .optional()
    .nullable(),
});

export const menuItemSchema = z.object({
  title: z.string().trim().min(1).max(160),
  category: z.enum(['appetizer', 'main', 'side', 'dessert', 'drink', 'other']).default('main'),
  description: z.string().trim().max(1000).default(''),
  dietaryTags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
});

export const foodPrefSchema = z.object({
  guestName: z.string().trim().min(1).max(120).optional(),
  prefType: z.enum(['allergy', 'dislike', 'like', 'dietary']),
  item: z.string().trim().min(1).max(160),
  notes: z.string().trim().max(400).default(''),
});

export const routeInputSchema = z.object({
  fromLat: z.coerce.number().min(-90).max(90),
  fromLng: z.coerce.number().min(-180).max(180),
  profile: z.enum(['car', 'bike', 'foot']).default('car'),
});

export const chatMessageSchema = z.object({
  body: z.string().trim().min(1).max(2000),
});

export const announcementSchema = z.object({
  title: z.string().trim().min(1).max(160),
  body: z.string().trim().min(1).max(4000),
});

export function buildRsvpNotification({ previousStatus, newStatus, guestName, partyTitle, reason }) {
  const reasonSuffix = reason ? ` Reason: "${reason}"` : '';
  if (newStatus === 'cancelled') {
    return {
      type: 'rsvp_cancelled',
      title: `${guestName} cancelled attendance`,
      message: `${guestName} cancelled their RSVP for "${partyTitle}".${reasonSuffix}`,
    };
  }
  if (previousStatus && previousStatus !== newStatus) {
    return {
      type: 'rsvp_updated',
      title: `${guestName} updated RSVP to ${newStatus}`,
      message: `${guestName} changed RSVP for "${partyTitle}" from ${previousStatus} to ${newStatus}.${reasonSuffix}`,
    };
  }
  return {
    type: 'rsvp_received',
    title: `${guestName} responded: ${newStatus}`,
    message: `${guestName} ${newStatus} the invitation to "${partyTitle}".${reasonSuffix}`,
  };
}

export function summarizeFoodPreferences(preferences) {
  const summary = {
    allergies: {},
    dislikes: {},
    likes: {},
    dietary: {},
  };

  for (const pref of preferences) {
    const bucket =
      pref.pref_type === 'allergy'
        ? summary.allergies
        : pref.pref_type === 'dislike'
          ? summary.dislikes
          : pref.pref_type === 'like'
            ? summary.likes
            : summary.dietary;
    const key = pref.item.trim().toLowerCase();
    if (!bucket[key]) {
      bucket[key] = { item: pref.item.trim(), count: 0, guests: [] };
    }
    bucket[key].count += 1;
    bucket[key].guests.push(pref.guest_name);
  }

  return {
    allergies: Object.values(summary.allergies).sort((a, b) => b.count - a.count),
    dislikes: Object.values(summary.dislikes).sort((a, b) => b.count - a.count),
    likes: Object.values(summary.likes).sort((a, b) => b.count - a.count),
    dietary: Object.values(summary.dietary).sort((a, b) => b.count - a.count),
  };
}
