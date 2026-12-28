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
  lastCompletedDate?: string; // yyyy-MM-dd
  completedAt?: string;
  completedByName?: string;
  timestamp?: string; // when it was added
  voiceNotice?: boolean;
}

export interface HealthLog {
  id: string;
  elderlyId: string;
  authorId?: string;
  type: 'wellness' | 'symptom' | 'emergency';
  data: {
    transcript?: string;
    line?: Line; // the answer to the daily check-in, in one line for the family
  };
  timestamp: string;
  summary?: string;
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
