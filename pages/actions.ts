import { expect, test } from '@playwright/test';

/**
 * Repeats a UI action until its effect is visible.
 *
 * Workaround for interactions WebKit drops right after a client-side page change
 * (docs/flaky-tests.md, F-001 and F-002). Keep `action` idempotent and short-timed.
 * When more than one attempt was needed, the test gets an `action-retried` annotation in the
 * report, so the workaround never hides silently — a real "needs two clicks" bug would show up
 * there.
 */
export async function repeatUntil(
  name: string,
  action: () => Promise<void>,
  effect: () => Promise<void>,
): Promise<void> {
  let attempts = 0;
  await expect(async () => {
    attempts++;
    await action();
    await effect();
  }).toPass({ timeout: 10_000 });

  if (attempts > 1) {
    test.info().annotations.push({
      type: 'action-retried',
      description: `${name}: ${attempts} attempts`,
    });
  }
}
