'use strict';

const { randomUUID } = require('crypto');

/**
 * A tiny in-memory, async job queue.
 *
 * Why hand-rolled instead of BullMQ/Celery? The assignment explicitly allows
 * "any job queue or async processing mechanism", and a real queue would pull
 * in Redis + a broker, breaking the zero-setup goal. This class mirrors the
 * important semantics of a real queue so the design intent is clear:
 *
 *   - enqueue() returns immediately (non-blocking) — the HTTP request that
 *     triggers a job does NOT wait for the job to finish.
 *   - Jobs run on background "workers" (async loops) decoupled from the
 *     request/response cycle, driven by the Node event loop.
 *   - Bounded concurrency, retries with backoff, and per-type handlers.
 *
 * To move to a distributed queue later, only this file and `index.js` (the
 * wiring) need to change; producers keep calling `queue.enqueue(type, data)`.
 */
class JobQueue {
  constructor({ concurrency = 2, maxAttempts = 3 } = {}) {
    this.concurrency = concurrency;
    this.maxAttempts = maxAttempts;
    this.handlers = new Map(); // type -> async (data, job) => void
    this.queue = []; // pending jobs (FIFO)
    this.activeWorkers = 0;
    this.processed = 0;
    this.failed = 0;
  }

  /** Register the function that processes a given job type. */
  register(type, handler) {
    this.handlers.set(type, handler);
    return this;
  }

  /**
   * Add a job. Non-blocking: schedules a worker tick on the next event-loop
   * iteration and returns the job id synchronously.
   */
  enqueue(type, data = {}) {
    if (!this.handlers.has(type)) {
      // Fail loud in dev rather than silently dropping work.
      throw new Error(`No handler registered for job type "${type}"`);
    }
    const job = {
      id: randomUUID(),
      type,
      data,
      attempts: 0,
      enqueuedAt: Date.now(),
    };
    this.queue.push(job);
    // Kick the workers without blocking the caller.
    setImmediate(() => this._drain());
    return job.id;
  }

  _drain() {
    while (this.activeWorkers < this.concurrency && this.queue.length > 0) {
      const job = this.queue.shift();
      this.activeWorkers += 1;
      // Fire and forget; _runJob never throws.
      this._runJob(job).finally(() => {
        this.activeWorkers -= 1;
        if (this.queue.length > 0) setImmediate(() => this._drain());
      });
    }
  }

  async _runJob(job) {
    const handler = this.handlers.get(job.type);
    job.attempts += 1;
    try {
      await handler(job.data, job);
      this.processed += 1;
    } catch (err) {
      if (job.attempts < this.maxAttempts) {
        // Exponential-ish backoff before requeueing.
        const delay = 100 * job.attempts;
        console.warn(
          `[queue] job ${job.id} (${job.type}) failed on attempt ${job.attempts}: ${err.message}. Retrying in ${delay}ms`
        );
        setTimeout(() => {
          this.queue.push(job);
          this._drain();
        }, delay);
      } else {
        this.failed += 1;
        console.error(
          `[queue] job ${job.id} (${job.type}) permanently failed after ${job.attempts} attempts: ${err.message}`
        );
      }
    }
  }

  /** Snapshot of queue health — handy for a /health endpoint or tests. */
  stats() {
    return {
      pending: this.queue.length,
      active: this.activeWorkers,
      processed: this.processed,
      failed: this.failed,
      concurrency: this.concurrency,
    };
  }
}

module.exports = JobQueue;
