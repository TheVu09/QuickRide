import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('returns ok for driver-service', () => {
    expect(new HealthController().check()).toEqual({ status: 'ok', service: 'driver-service' });
  });
});
