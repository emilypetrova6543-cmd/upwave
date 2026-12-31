export type EventType = 'checkin' | 'spin';

export function notifyTaskSubmittedForEvents() {
  window.dispatchEvent(new CustomEvent('dm-task-submitted-for-events'));
}

export function notifyEventClaimed(eventType: EventType) {
  window.dispatchEvent(new CustomEvent('dm-event-claimed', { detail: { eventType } }));
}
