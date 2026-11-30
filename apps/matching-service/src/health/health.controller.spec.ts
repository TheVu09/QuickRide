import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('returns ok for matching-service', () => {
    expect(new HealthController().check()).toEqual({ status: 'ok', service: 'matching-service' });
  });
});
