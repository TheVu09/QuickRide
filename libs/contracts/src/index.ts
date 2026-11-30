export type ServiceName =
  | 'gateway'
  | 'ride-service'
  | 'driver-service'
  | 'matching-service';

export type HealthResponse = {
  status: 'ok';
  service: ServiceName;
};

export type RideStatus =
  | 'REQUESTED'
  | 'MATCHING'
  | 'ASSIGNED'
  | 'ARRIVING'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_DRIVER';

export type RideSummary = {
  id: string;
  status: RideStatus;
  pickupAddress: string;
  dropoffAddress: string;
  fareCents: number | null;
};

export const EVENTS = {
  rideRequested: 'ride.requested',
  rideAssigned: 'ride.assigned',
  rideStatusChanged: 'ride.status_changed',
  rideCancelled: 'ride.cancelled',
  rideNoDriver: 'ride.no_driver',
  rideTripSummary: 'ride.trip_summary',
  offerCreated: 'offer.created',
  offerAccepted: 'offer.accepted',
  offerDeclined: 'offer.declined',
  offerExpired: 'offer.expired',
  driverStatusChanged: 'driver.status_changed',
} as const;
