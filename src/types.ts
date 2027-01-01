import type { Line } from './lib/checkin';
import type { Deed, Look } from './lib/tools';

export enum UserRole {
  FAMILY_MEMBER = 'family_member',
  ELDERLY = 'elderly'
}

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  familyId: string;
  lastLocation?: {
    lat: number;
    lng: number;
    updatedAt: string;
  };
  preferences?: {
    language?: string;
    timeZone?: string; // set by the elderly person's device; reminder times are in this zone
    phones?: Record<string, Phone>; // the devices this person gets notifications on, by an id of their own
  };
}

/** Where a browser's push service finds one device, also while Atheer is closed on it */
export interface Phone {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  lang: string; // of its screen
}

export interface Family {
  name: string;
  code: string;
  members: string[];
  createdAt?: string;
  emergencyNumber?: string;
  sample?: boolean; // made up, for people who only want to look (src/lib/trySample.ts)
}

export interface Reminder {
  id: string;
  elderlyId: string;
  title: string;
  type: 'medication' | 'appointment' | 'check-in';
  time: string; // HH:mm
  status: 'pending' | 'completed' | 'missed'; // legacy: lastCompletedDate decides what is done
  asks?: boolean; // Atheer asks how they are at this time, instead of reminding them of something
  repeat?: 'daily' | 'once'; // missing means daily
  date?: string; // yyyy-MM-dd, for one-off reminders
  ends?: string; // yyyy-MM-dd, the last day of a daily one. Missing if it goes on
  lastCompletedDate?: string; // yyyy-MM-dd
  completedAt?: string;
  completedByName?: string;
  timestamp?: string; // when it was added
  starts?: string; // yyyy-MM-dd, the first day it is for. Missing from before there was a history
  history?: Record<string, Mark>; // by day, yyyy-MM-dd. What is not in it was not marked
  removedOn?: string; // yyyy-MM-dd. Out of the schedule since then, and only here for its history
  keptOn?: string; // yyyy-MM-dd, when someone in the family last decided against a better time
  voiceNotice?: boolean;
  stock?: Stock; // the tablets at home. Missing if nobody has counted them
  watch?: { day: string; told?: string; taker?: Taker }; // about the dose of that day, if it was not marked. `told`: when the family was
}

/** Someone in the family who said they will see to it */
export interface Taker {
  uid: string;
  name: string;
  at: string;
}

/** The same on every reminder of one box, except `each` */
export interface Stock {
  box: string; // reminders with the same one share the tablets
  count: number; // how many there were at `at`
  at: string;
  each: number; // taken each time, in steps of 0.5
  taker?: Taker; // will buy more
  told?: 'low' | 'last'; // what the family has already been warned of
  toldAt?: string;
}

/** One time that a reminder was marked as done */
export interface Mark {
  at: string;
  by: string; // the name
  own?: boolean; // by the person being cared for. Only then `at` says something about when they did it
  time: string; // HH:mm, the time it had that day
}

export interface HealthLog {
  id: string;
  elderlyId: string;
  authorId?: string;
  type: 'wellness' | 'symptom' | 'emergency' | 'weekly';
  data: {
    transcript?: string;
    line?: Line; // the answer to the daily check-in, in one line for the family
    week?: Summary; // for 'weekly', which is not a note
  };
  timestamp: string;
  summary?: string;
}

/** What Atheer wrote about seven days */
export interface Summary {
  from: string; // yyyy-MM-dd
  to: string;
  family: Line;
  doctor: Line;
}

export type AlertType =
  | 'emergency_services' | 'manual_sos' | 'voice_emergency'
  | 'fall' | 'missed_medication' | 'unresponsive';

export interface EmergencyAlert {
  id: string;
  elderlyId: string;
  familyId: string;
  type: AlertType;
  status: 'active' | 'resolved';
  notifiedMemberId?: string;
  raisedBy?: string;
  said?: string; // the words to Atheer that raised it
  location?: { lat: number; lng: number; updatedAt: string };
  going?: Record<string, { name: string; at: string }>; // who is on the way, by uid
  resolvedByName?: string;
  resolvedAt?: string;
  timestamp: string;
}

export interface Message {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  via?: 'atheer'; // said to Atheer, which passed it on
  timestamp: string;
}

export interface UserLocation {
  id: string; // userId
  userId: string;
  displayName: string;
  lat: number;
  lng: number;
  isActive: boolean;
  updatedAt: string;
}

export interface VoiceInteraction {
  id: string;
  userId: string;
  userText: string;
  aiResponse: string;
  timestamp: string;
  language: string;
  did?: Deed[]; // what Atheer did about it
  looked?: Look[]; // what it looked at first
}
