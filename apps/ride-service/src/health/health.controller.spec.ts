import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('returns ok for ride-service', () => {
    expect(new HealthController().check()).toEqual({ status: 'ok', service: 'ride-service' });
  });
});
