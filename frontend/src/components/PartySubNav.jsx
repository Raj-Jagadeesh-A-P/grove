import { NavLink } from 'react-router-dom';
import {
  Users,
  UtensilsCrossed,
  MapPin,
  MessageSquare,
  Images,
  Megaphone,
  CheckCircle2,
} from 'lucide-react';

export default function PartySubNav({ partyId }) {
  const links = [
    { to: `/parties/${partyId}/guests`, label: 'Guests & RSVP', icon: Users },
    { to: `/parties/${partyId}/rsvp`, label: 'My RSVP', icon: CheckCircle2 },
    { to: `/parties/${partyId}/menu`, label: 'Menu & Food', icon: UtensilsCrossed },
    { to: `/parties/${partyId}/map`, label: 'Map & Route', icon: MapPin },
    { to: `/parties/${partyId}/chat`, label: 'Chat', icon: MessageSquare },
    { to: `/parties/${partyId}/gallery`, label: 'Gallery', icon: Images },
    { to: `/parties/${partyId}/announcements`, label: 'Updates', icon: Megaphone },
  ];

  return (
    <div className="mb-6 flex gap-2 overflow-x-auto pb-1">
      {links.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            `inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
              isActive
                ? 'border-stone-900 bg-stone-900 text-white'
                : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
            }`
          }
        >
          <Icon className="h-4 w-4" />
          <span>{label}</span>
        </NavLink>
      ))}
    </div>
  );
}
