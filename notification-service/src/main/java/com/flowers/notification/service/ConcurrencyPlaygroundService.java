package com.flowers.notification.service;

import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

@Service
public class ConcurrencyPlaygroundService {

    public static class TaskLog {
        private String taskId;
        private String threadName;
        private long durationMs;
        private String status;
        private String stepLogs;

        public TaskLog(String taskId, String threadName, long durationMs, String status, String stepLogs) {
            this.taskId = taskId;
            this.threadName = threadName;
            this.durationMs = durationMs;
            this.status = status;
            this.stepLogs = stepLogs;
        }

        public String getTaskId() { return taskId; }
        public String getThreadName() { return threadName; }
        public long getDurationMs() { return durationMs; }
        public String getStatus() { return status; }
        public String getStepLogs() { return stepLogs; }
    }

    public static class ExecutionSummary {
        private String mode;
        private long totalTimeMs;
        private int threadsCreated;
        private List<TaskLog> logs;

        public ExecutionSummary(String mode, long totalTimeMs, int threadsCreated, List<TaskLog> logs) {
            this.mode = mode;
            this.totalTimeMs = totalTimeMs;
            this.threadsCreated = threadsCreated;
            this.logs = logs;
        }

        public String getMode() { return mode; }
        public long getTotalTimeMs() { return totalTimeMs; }
        public int getThreadsCreated() { return threadsCreated; }
        public List<TaskLog> getLogs() { return logs; }
    }

    // A helper task simulating notification delivery. Takes 100-300ms.
    private void simulateWork(int ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    /**
     * 1. MANUAL THREADS
     * Creates a new Thread object for each task manually.
     * Shows why this is inefficient (high resource footprint, manual lifecycle management, no pool reuse).
     */
    public ExecutionSummary runManualThreads(int taskCount) {
        long startTime = System.currentTimeMillis();
        List<TaskLog> logs = Collections.synchronizedList(new ArrayList<>());
        List<Thread> activeThreads = new ArrayList<>();

        for (int i = 1; i <= taskCount; i++) {
            final String taskId = "Task-" + i;
            Thread t = new Thread(() -> {
                long taskStart = System.currentTimeMillis();
                simulateWork(200); // simulate sending email
                long duration = System.currentTimeMillis() - taskStart;
                
                logs.add(new TaskLog(
                        taskId,
                        Thread.currentThread().getName(),
                        duration,
                        "SUCCESS",
                        "Manual thread spawned. Sent email notification."
                ));
            }, "Manual-Thread-" + i);
            activeThreads.add(t);
            t.start();
        }

        // Must manually join (wait for) all threads to aggregate results
        for (Thread t : activeThreads) {
            try {
                t.join();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }

        long totalTime = System.currentTimeMillis() - startTime;
        return new ExecutionSummary("Manual Threads", totalTime, taskCount, logs);
    }

    /**
     * 2. FIXED THREAD POOL (ExecutorService)
     * Reuses a fixed set of threads. Shows thread pool saturation and task queuing.
     * Uses Callable to show how we can return values.
     */
    public ExecutionSummary runFixedThreadPool(int taskCount, int poolSize) {
        long startTime = System.currentTimeMillis();
        ExecutorService executor = Executors.newFixedThreadPool(poolSize);
        List<Future<TaskLog>> futures = new ArrayList<>();

        for (int i = 1; i <= taskCount; i++) {
            final String taskId = "Task-" + i;
            // Submit a Callable task (returns a value)
            Callable<TaskLog> task = () -> {
                long taskStart = System.currentTimeMillis();
                simulateWork(200);
                long duration = System.currentTimeMillis() - taskStart;
                return new TaskLog(
                        taskId,
                        Thread.currentThread().getName(),
                        duration,
                        "SUCCESS",
                        "Fixed pool task executed via Callable."
                );
            };
            futures.add(executor.submit(task));
        }

        List<TaskLog> logs = new ArrayList<>();
        for (Future<TaskLog> future : futures) {
            try {
                // Future.get() blocks until the specific task finishes
                logs.add(future.get());
            } catch (Exception e) {
                logs.add(new TaskLog("N/A", "N/A", 0, "FAILED", e.getMessage()));
            }
        }

        // Graceful shutdown
        executor.shutdown();
        long totalTime = System.currentTimeMillis() - startTime;
        return new ExecutionSummary("Fixed Thread Pool (" + poolSize + " threads)", totalTime, poolSize, logs);
    }

    /**
     * 3. CACHED THREAD POOL (ExecutorService)
     * Spawns threads dynamically and caches them. Reuses threads if available.
     * Demonstrates how cached pool grows to match concurrency spikes.
     */
    public ExecutionSummary runCachedThreadPool(int taskCount) {
        long startTime = System.currentTimeMillis();
        ExecutorService executor = Executors.newCachedThreadPool();
        List<Future<TaskLog>> futures = new ArrayList<>();

        for (int i = 1; i <= taskCount; i++) {
            final String taskId = "Task-" + i;
            // Demonstrates submitting a Runnable task (no return value, but we track inside logs)
            final int taskIndex = i;
            futures.add(executor.submit(() -> {
                long taskStart = System.currentTimeMillis();
                simulateWork(200);
                long duration = System.currentTimeMillis() - taskStart;
                return new TaskLog(
                        taskId,
                        Thread.currentThread().getName(),
                        duration,
                        "SUCCESS",
                        "Cached pool task executed."
                );
            }));
        }

        List<TaskLog> logs = new ArrayList<>();
        for (Future<TaskLog> future : futures) {
            try {
                logs.add(future.get());
            } catch (Exception e) {
                logs.add(new TaskLog("N/A", "N/A", 0, "FAILED", e.getMessage()));
            }
        }

        // Check active thread count during cached executor operations
        int approxPeakThreads = 0;
        if (executor instanceof ThreadPoolExecutor) {
            approxPeakThreads = ((ThreadPoolExecutor) executor).getLargestPoolSize();
        }

        executor.shutdown();
        long totalTime = System.currentTimeMillis() - startTime;
        return new ExecutionSummary("Cached Thread Pool", totalTime, approxPeakThreads, logs);
    }

    /**
     * 4. COMPLETABLE FUTURE PIPELINE
     * Chaining asynchronous tasks (Fetch Order details -> Generate PDF -> Send Email).
     * Demonstrates async non-blocking aggregation.
     */
    public ExecutionSummary runCompletableFuturePipeline(int taskCount) {
        long startTime = System.currentTimeMillis();
        // Create custom pool to easily identify threads
        ExecutorService customPool = Executors.newFixedThreadPool(8, r -> new Thread(r, "CompletableFuture-Worker"));
        List<CompletableFuture<TaskLog>> futures = new ArrayList<>();

        for (int i = 1; i <= taskCount; i++) {
            final String taskId = "Task-" + i;
            
            // Pipeline Step 1: Fetch Order Metadata (returns String)
            CompletableFuture<TaskLog> pipeline = CompletableFuture.supplyAsync(() -> {
                long start = System.currentTimeMillis();
                simulateWork(50);
                return "Order-Metadata-[" + taskId + "]";
            }, customPool)
            // Pipeline Step 2: Generate PDF Receipt (takes metadata, returns PDF url)
            .thenApplyAsync(metadata -> {
                simulateWork(100);
                return metadata + " -> PDF_Receipt_Generated";
            }, customPool)
            // Pipeline Step 3: Send Email & produce TaskLog
            .thenApplyAsync(receiptState -> {
                long taskStart = System.currentTimeMillis();
                simulateWork(100);
                long duration = System.currentTimeMillis() - taskStart;
                return new TaskLog(
                        taskId,
                        Thread.currentThread().getName(),
                        duration,
                        "SUCCESS",
                        "Pipeline Complete: " + receiptState + " (Emailed successfully)"
                );
            }, customPool);

            futures.add(pipeline);
        }

        // Wait for all CompletableFutures to finish
        CompletableFuture<Void> allOf = CompletableFuture.allOf(futures.toArray(new CompletableFuture[0]));
        
        // Wait and join
        allOf.join();

        List<TaskLog> logs = new ArrayList<>();
        for (CompletableFuture<TaskLog> cf : futures) {
            try {
                logs.add(cf.get());
            } catch (Exception e) {
                logs.add(new TaskLog("N/A", "N/A", 0, "FAILED", e.getMessage()));
            }
        }

        customPool.shutdown();
        long totalTime = System.currentTimeMillis() - startTime;
        return new ExecutionSummary("CompletableFuture Pipeline", totalTime, 8, logs);
    }
}
