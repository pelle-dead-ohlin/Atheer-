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
    language: string;
  };
}

export interface Reminder {
  id: string;
  elderlyId: string;
  title: string;
  type: 'medication' | 'appointment' | 'check-in';
  time: string;
  status: 'pending' | 'completed' | 'missed';
  voiceNotice?: boolean;
}

export interface HealthLog {
  id: string;
  elderlyId: string;
  type: 'wellness' | 'symptom' | 'emergency';
  data: any;
  timestamp: string;
  summary: string;
}

export interface EmergencyAlert {
  id: string;
  elderlyId: string;
  familyId: string;
  type: 'fall' | 'missed_medication' | 'unresponsive' | 'manual_sos';
  status: 'active' | 'resolved';
  notifiedMemberId?: string;
  timestamp: string;
}

export interface Message {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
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
}
