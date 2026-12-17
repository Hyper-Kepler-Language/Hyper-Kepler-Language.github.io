---
title: Work done while compiling
description: Constants, compile functions that the compiler runs, what they may do, and their limits.
---

## Constants

A `const` is worked out while the program is compiled. It stands at the top of a file or
in a function, and it can be the length of an array or a pattern of a `switch`.

```hkl title="constants.hkl" run
import std::io;
import std::string;
import std::text;
import std::time;

const int columns = 8;
const int cells = columns * columns;
const int? port = parse_int("8080");

int main() {
    const int february = days_in_month(2024, 2);
    bool[cells] board = [false; cells];
    println(ref format "{(ref board).len()} cells, {february} days, port {(ref port).or(80)}");
    return 0;
}
```

```text output title="output"
64 cells, 29 days, port 8080
```

A constant may call functions, as `parse_int` and `days_in_month` here: those that are
declared `compile`. The pure functions of the standard library are, for text, numbers,
bits, dates and sorting.

A constant cannot use what is known only while the program runs:

```hkl fails
int doubled(copy int n) {
    const int twice = n * 2;
    return twice;
}

int main() {
    return doubled(1);
}
```

```text output title="output"
error: the constant `twice` cannot use `n`: a constant is known when the program is compiled, and `n` is known only while it runs
```

## Your own `compile` functions

`compile` in front of a function lets the compiler run it. This table is in the program
when it starts; nothing builds it at run time:

```hkl title="crc.hkl" run
import std::io;
import std::string;
import std::text;

compile uint32[256] make_table() {
    mut uint32[256] table = [0; 256];
    for (int i in 0..256) {
        mut uint32 c = i as uint32;
        for (int k in 0..8) {
            c = if (c & 1) == 1 { 0xEDB88320 ^ (c >> 1); } else { c >> 1; };
        }
        table[i] = copy c;
    }
    return table;
}

const uint32[256] table = make_table();

compile uint32 crc32(ref str text) {
    mut uint32 crc = 0xFFFFFFFF;
    for (int i in 0..(ref text).len()) {
        int at = ((crc ^ (ref text).byte(copy i) as uint32) & 0xFF) as int;
        crc = table[at] ^ (crc >> 8);
    }
    return ~crc;
}

const uint32 known = crc32("hkl");      // while compiling

int main() {
    uint32 now = crc32("hkl");          // while the program runs
    println(ref format "{known == now}");
    return 0;
}
```

```text output title="output"
true
```

There is one function, not two versions of it. The compiler runs it where a constant is
needed, and everywhere else a call is an ordinary call.

## What they may do

Almost everything safe hkl can: loops, recursion, `String`, `List`, `Map`, types, enums,
generics, interfaces and closures.

```hkl title="sorted.hkl" run
import std::container;
import std::io;
import std::list;
import std::sort;
import std::string;

// The numbers, the one with the largest last digit first.
compile int[4] by_last_digit(copy int[4] given) {
    mut int[4] numbers = copy given;
    sort_by(borrow numbers, function bool(ref int a, ref int b) { return a % 10 > b % 10; });
    return numbers;
}

const int[4] order = by_last_digit([31, 18, 45, 22]);

int main() {
    println(ref format "{order[0]} {order[1]} {order[2]} {order[3]}");
    return 0;
}
```

```text output title="output"
18 45 22 31
```

They may not do what could make the same source build differently: no files, network,
clock, environment or output, and no `unsafe`, C or tasks. The compiler checks this
where the function is declared.

What stops a program stops the compiler's run too, and is an error at that place: an
index out of range, a division by zero, a `panic`. A run that does not end is stopped
after ten million steps, so a mistake cannot hang a build.

The rules in full are in the [reference](/reference/compile-time-functions/).

Next: [Annotations](/learn/annotations/).
