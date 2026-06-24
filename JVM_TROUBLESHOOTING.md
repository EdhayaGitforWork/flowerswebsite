# JVM Troubleshooting & Performance Analysis Guide

This guide is designed as an interactive companion to the **Aura Flowers Sandbox**. It covers critical JVM internals, memory management, and debugging tools requested for production and financial services interviews.

---

## 1. Capturing & Analyzing Heap Dumps (OOM)

When a Java application runs out of memory, it throws a `java.lang.OutOfMemoryError: Java heap space`. To debug this in production, you must analyze a **Heap Dump** (a binary snapshot of all objects in the JVM heap at a specific moment).

### A. Automatic Heap Dump on OOM
To tell the JVM to automatically write a heap dump when it crashes due to an OutOfMemoryError, start your Spring Boot application with the following VM options:
```bash
java -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=./dumps/ -jar order-service.jar
```
*   `-XX:+HeapDumpOnOutOfMemoryError`: Enables the automatic dump mechanism.
*   `-XX:HeapDumpPath=...`: Specifies the directory or file name where the `.hprof` heap dump will be saved.

### B. Manual Heap Dump Capture
If the application is slow or showing warning signs but hasn't crashed yet, you can capture a heap dump manually.
First, find the Process ID (PID) of your running Spring Boot application:
*   **Windows (PowerShell):** `Get-Process | Where-Object {$_.ProcessName -eq "java"}`
*   **Linux/macOS:** `jps -l` or `ps aux | grep java`

Then, run either of the following commands:
1.  **Using `jmap` (Standard JDK tool):**
    ```bash
    jmap -dump:live,format=b,file=order_service_heap.hprof <PID>
    ```
    *   `live`: Only dumps active, reachable objects (triggers a Full GC first to clear unreferenced objects). Recommended for leak hunting.
2.  **Using `jcmd` (Modern recommended tool):**
    ```bash
    jcmd <PID> GC.heap_dump C:\dumps\order_service_heap.hprof
    ```

### C. Analyzing the Heap Dump
Import the `.hprof` file into **VisualVM** (built into some JDKs or downloaded separately) or **Eclipse MAT (Memory Analyzer Tool)**:
1.  **Identify Leak Suspects:** Check the "Leak Suspects" report. Look for the class holding the largest chunk of memory.
2.  **Inspect Class Counts:** Sort by instance count and size. You'll see `byte[]` or `java.lang.Object[]` at the top.
3.  **Trace Retention Graphs (Paths to GC Roots):**
    *   Find the instances of your suspicious class.
    *   Right-click and select **Exclude weak/soft references** to see **Shortest Path to GC Roots**.
    *   This shows who is keeping the object alive. In our sandbox, you will trace the leaked `byte[]` array back to the `leakList` static variable in `OrderController`, preventing garbage collection!

---

## 2. Debugging Thread Deadlocks

A deadlock occurs when Thread A holds Resource 1 and waits for Resource 2, while Thread B holds Resource 2 and waits for Resource 1. Neither can progress.

### A. Capture Thread Dumps
A thread dump is a text snapshot of the stack trace of all active threads in the JVM.
1.  **Using `jstack`:**
    ```bash
    jstack -l <PID> > thread_dump.txt
    ```
2.  **Using `jcmd`:**
    ```bash
    jcmd <PID> Thread.print > thread_dump.txt
    ```

### B. Inspecting the Deadlock
Open the captured `thread_dump.txt` file and scroll to the very bottom.
The JDK is smart enough to automatically perform deadlock detection. You will see a section like:
```text
Found one Java-level deadlock:
=============================
"Sandbox-Deadlock-Thread-1":
  waiting to lock monitor 0x0000021b01c34a00 (object 0x0000000712a32c40, a java.lang.Object),
  which is held by "Sandbox-Deadlock-Thread-2"

"Sandbox-Deadlock-Thread-2":
  waiting to lock monitor 0x0000021b01c34b00 (object 0x0000000712a32c30, a java.lang.Object),
  which is held by "Sandbox-Deadlock-Thread-1"
```
It lists the lines of code where the block occurred, letting you quickly trace the synchronizations causing the deadlock.

---

## 3. Reading Garbage Collection (GC) Logs

GC logs are essential to monitor memory allocation rates, GC pauses, and heap health.

### A. Enabling GC Logging (Java 9+)
Modern JVMs use unified JVM logging. Enable GC logging using:
```bash
java -Xlog:gc*,gc+phases=debug:file=./logs/gc.log:time,uptime,pid:filecount=5,filesize=100M -jar app.jar
```
*   `gc*`: Logs all GC related events.
*   `file=...`: Path to the log file.
*   `filecount=5,filesize=100M`: Log rotation settings to prevent disk fill-up.

### B. Reading the Logs
A typical GC log entry looks like this:
```text
[2026-06-18T12:00:01.123+0100][0.082s][info][gc,start    ] GC(12) Garbage Collection (G1 Evacuation Pause) (young)
[2026-06-18T12:00:01.128+0100][0.087s][info][gc,heap     ] GC(12) Eden regions: 24->0(32), Survivors: 4->4(8), Old: 48->48(120)
[2026-06-18T12:00:01.130+0100][0.089s][info][gc          ] GC(12) Pause Young (Normal) (G1 Evacuation Pause) 76M->52M(160M) 6.421ms
```
**Key elements to monitor:**
1.  **GC Pause Duration:** (e.g. `6.421ms` at the end). In low-latency systems (financial services), you want GC pauses under `10ms`.
2.  **Memory Reclamation:** `76M->52M(160M)`. Tells you the heap went from 76MB down to 52MB after collection, out of a 160MB total capacity.
3.  **Collection Type:** `(young)` or `(mixed)` or `Full GC`. If you see frequent `Full GC (Allocation Failure)`, it means the old generation is filling up faster than GC can clean it, signaling a memory leak or undersized heap.

---

## 4. JVM Memory Model: Heap, Metaspace & Native Memory

JVM memory is split into distinct regions, each serving different purposes:

| Memory Region | What It Stores | How to Size / Configure | Behavior on Overflow |
| :--- | :--- | :--- | :--- |
| **Heap Memory** | All active objects and arrays instantiated in Java. | `-Xms<size>` (initial heap)<br>`-Xmx<size>` (maximum heap) | Throws `java.lang.OutOfMemoryError: Java heap space` |
| **Metaspace** | Class metadata, method descriptions, constant pool definitions. | `-XX:MetaspaceSize`<br>`-XX:MaxMetaspaceSize` | Throws `java.lang.OutOfMemoryError: Metaspace` |
| **Native Memory** | Thread stacks, JNI (Java Native Interface) allocations, bytecode caches, internal GC buffers, direct ByteBuffers (off-heap memory). | `-XX:MaxDirectMemorySize` (for ByteBuffers)<br>`-Xss<size>` (thread stack size, e.g., `-Xss1m`) | Throws `java.lang.OutOfMemoryError: Direct buffer memory` or host OS runs out of RAM. |

### Diagnostic command: Native Memory Tracking (NMT)
To troubleshoot Native Memory leaks (off-heap), run your app with:
```bash
-XX:NativeMemoryTracking=summary
```
Then query current allocations using:
```bash
jcmd <PID> VM.native_memory baseline
jcmd <PID> VM.native_memory detail.diff
```
This will output exact native allocations (e.g., Thread stacks, GC, Compiler, Symbol cache), showing what is consuming off-heap RAM.
