import { afterEach } from 'vitest'

/**
 * The vitest worker reads RPC replies only in a macrotask, and its RPC timeout is 60 s. A file of synchronous tests
 * awaits only microtasks between tests, so 60 s of them in a row fail the run with "Timeout calling onTaskUpdate".
 */
afterEach(() => new Promise<void>((resolve) => setTimeout(resolve, 0)))
