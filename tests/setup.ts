import { afterEach } from 'vitest';

// Whole-match tests never pause. Without a break between them the worker cannot answer the test runner,
// which gives up after 60 seconds on a slow machine and fails a run in which every test passed.
afterEach(() => new Promise<void>(resolve => { setTimeout(resolve, 0); }));
