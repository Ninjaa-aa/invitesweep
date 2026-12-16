import { classify } from '../../src/core/classify';

describe('classify', () => {
  it.each([
    [200, 'done'],
    [201, 'done'],
    [204, 'done'],
    [404, 'gone'],
    [410, 'gone'],
    [401, 'signed-out'],
    [403, 'forbidden'],
    [429, 'rate-limited'],
    [999, 'rate-limited'],
    [0, 'transient'],
    [500, 'transient'],
    [503, 'transient'],
    [400, 'rejected'],
    [409, 'rejected'],
    [422, 'rejected'],
  ])('maps %i to %s', (status, type) => {
    expect(classify(status).type).toBe(type);
  });
});
