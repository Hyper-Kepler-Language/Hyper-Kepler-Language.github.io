---
title: Tasks
description: routine, invoke, group and wait; loops that run at once; what tasks share; stopping tasks.
---

A program does several things at once by starting routines as tasks. There is no
`async` and no `await`: a task has a stack of its own and runs on a thread of the
operating system, so a function is the same function whether a task runs it or not,
and any function can be called from a task, also one that waits.

## Starting tasks and waiting for them

```hkl title="tasks.hkl" run
import std::io;
import std::list;
import std::string;
import std::text;

// `routine` says that a function may be started as a task. It stays an ordinary
// function: it can be called like any other.
routine int count_words(ref str text) {
    return split(ref text, ' ').len();
}

routine void fill(borrow List<int> numbers, copy int from, copy int count) {
    for (int i in 0..count) {
        (borrow numbers).push(from + i);
    }
}

int main() {
    str[3] lines = ["one two three", "four", "five six"];

    group tasks;
    mut int[3] counts = [0; 3];
    for (int i in 0..3) {
        counts[i] = invoke count_words(ref lines[i]) in tasks;
    }
    wait tasks;              // from here on `counts` can be read
    println(ref format "words: {counts[0] + counts[1] + counts[2]}");

    mut List<int> low = new List<int>();
    mut List<int> high = new List<int>();
    invoke fill(borrow low, 0, 3) in tasks;
    invoke fill(borrow high, 100, 3) in tasks;
    wait tasks;
    println(ref format "{low} {high}");

    println(ref format "{wait invoke count_words("start one and wait")}");
    return 0;
}
```

```text output title="output"
words: 6
[0, 1, 2] [100, 101, 102]
4
```

- `invoke f(arguments)` starts the routine `f` as a task. Calling `f` without `invoke`
  runs it right there.
- A `group` holds tasks; `invoke ... in tasks` puts the task into it, and `wait tasks;`
  waits until every task of the group is done. An `invoke` without `in` belongs to
  the function: the function waits for it before it returns. No task is still running
  when what started it is gone.
- The result goes to the place the `invoke` is assigned to, and is written when the
  task is done. The place cannot be used before the wait.
- What is passed with `ref` or `borrow` stays borrowed until the wait, so two tasks
  cannot both borrow one list. The borrow checker sees to it, as it does for calls.
- Where the number of tasks is not known beforehand, `invoke` gives a handle, a
  `Task<T>`, and `wait` on the handle gives the result.

The compiler checks a routine where it is declared: what it takes by `copy`, `deep`,
`move` or `borrow`, and what it gives, must be a type that can be sent to another task;
what it takes by `ref` must be one that can be shared between tasks. Whether a type
can be sent or shared follows from its fields. A type built on a raw `ptr` says it
with a promise: `unsafe extend Counter with Share { }`.

## Loops that run at once

`invoke for` splits a range of numbers into parts, one for every processor of the
machine (or as many as the environment variable `HKL_THREADS` says), and runs the
parts at once. The statement ends when every part is done.

```hkl title="parallel.hkl" run
import std::io;
import std::string;
import std::sync;

bool is_prime(copy int n) {
    if n < 2 {
        return false;
    }
    mut int d = 2;
    while d * d <= n {
        if n % d == 0 {
            return false;
        }
        d += 1;
    }
    return true;
}

int main() {
    mut int[1000] squares = [0; 1000];
    invoke for (int i in 0..1000) {
        squares[i] = i * i;          // each part writes only at its own numbers
    }
    println(ref format "the last square: {squares[999]}");

    Atomic primes = new Atomic(0);
    invoke for (int n in 0..100000) {
        if is_prime(copy n) {
            (ref primes).add(1);     // what the parts change together is made for it
        }
    }
    println(ref format "primes below 100000: {(ref primes).get()}");
    return 0;
}
```

```text output title="output"
the last square: 998001
primes below 100000: 9592
```

The body of an `invoke for` changes no variable from around the loop, and an element
only at the loop's own number. It cannot `break`, `return` or use `?`: the other parts
would go on.

## What tasks share

`std::sync` has what tasks share: `Atomic` and `AtomicBool`, `Lock<T>` (which owns the
value it guards), `ReadWriteLock<T>`, `Once<T>`, `Channel<T>` with its `Sender<T>` and
`Receiver<T>` ends, and `Shared<T>`, a pointer that counts its owners.

A `mut` module-level variable exists once for every task, and the compiler warns where
a routine uses one. State that tasks change together is a module-level variable
without `mut` whose type is a lock or an atomic number.

```hkl title="channel.hkl" run
import std::io;
import std::string;
import std::sync;

routine void square(move mut Receiver<int> numbers, move Sender<int> squares) {
    for (int n in borrow numbers) {
        switch by (ref squares).send(n * n) {
            ok => {}
            error e => { return; }
        }
    }
}

int main() {
    group tasks;
    Channel<int> squares = new Channel<int>(4);
    mut Receiver<int> results = (ref squares).receiver();
    {
        Channel<int> numbers = new Channel<int>(4);
        invoke square((ref numbers).receiver(), (ref squares).sender()) in tasks;
        invoke square((ref numbers).receiver(), (ref squares).sender()) in tasks;
        Sender<int> feed = (ref numbers).sender();
        for (int i in 0..10) {
            (ref feed).send(i + 1);
        }
    }
    mut int sum = 0;
    for (int value in borrow results) {
        sum += value;
    }
    wait tasks;
    println(ref format "sum of squares: {sum}");
    return 0;
}
```

```text output title="output"
sum of squares: 385
```

A channel is closed when its last sending end is gone; a `for` loop over the receiving
end stops then.

## Stopping tasks

`cancel tasks;` asks every task of a group to stop. Nothing is stopped by force: a task
finds out where it waits in the standard library (a pause, a channel, the network),
where the call fails with `Error::Cancelled`, which `?` hands on like any other error.
A task that computes for long asks `cancelled()` now and then. A group can have a time
limit, `(ref tasks).limit(milliseconds)`, and `return?` leaves a function after asking
its own tasks to stop.

## Threads

Tasks run on threads of the operating system, and tasks share threads: a thread whose
task is done runs the next one, so a program that starts tasks all the time soon
starts no new threads. A task keeps its thread while it waits. See
[Concurrency](/reference/concurrency/) for every rule.

Next: [unsafe and C](/learn/unsafe/).
