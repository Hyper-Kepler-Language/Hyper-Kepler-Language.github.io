---
title: unsafe and C
description: Raw pointers in unsafe blocks, calling C, functions that C calls, C functions as values, and C files in a package.
---

Safe hkl never has undefined behaviour. Code that the compiler cannot check, such as
following a raw pointer or calling C, is written inside `unsafe`, so that it is easy to
find.

## Calling C

A program is linked with the C library, so its functions can be declared in an
`extern "C"` block and called. A function of C is always called in an `unsafe` block:

```hkl title="c_library.hkl" run
import std::io;
import std::string;

extern "C" {
    uint64 strlen(copy ptr<uint8> text);
    int32 abs(copy int32 value);
    float c_sqrt(copy float value) as "sqrt";
    int64 c_time(copy ptr<int64> out) as "time";
}

int main() {
    uint64 length = unsafe { strlen(str_start("kepler")); };
    int32 positive = unsafe { abs(-42); };
    float root = unsafe { c_sqrt(2.0); };
    int64 now = unsafe { c_time(null<int64>); };
    println(ref format "{length} {positive} {root:.3} {now > 0}");
    return 0;
}
```

```text output title="output"
6 42 1.414 true
```

- `ptr<T>` is a raw pointer, usable only in `unsafe`. `null<T>` is the pointer to
  nothing of type `ptr<T>`; making one needs no `unsafe`, following it does. There is
  no `null` without a type.
- `as "name"` gives the name the function has in C. A name for one system can follow:
  `as "write" windows "_write"`, and after the system a processor, `x64` or `arm64`.
- `...` after the parameters takes more arguments, like `printf`.
- A text written in the program is followed by a zero byte, so `str_start("%d\n")` is
  also a text as C wants it. A `str` cut out of another is not: `hkl_c_string` makes a
  copy that is.

## Functions that need `unsafe`

A function whose caller must keep a promise that the compiler cannot check is declared
`unsafe`. It is called only inside an `unsafe` block, and its body is one:

```hkl title="unsafe_fn.hkl" fails
unsafe int read_at(copy ptr<int> place) {
    return copy place[0];
}

int main() {
    int[3] numbers = [1, 2, 3];
    ptr<int> start = unsafe { (ref numbers) as ptr<int>; };
    int first = unsafe { read_at(copy start); };
    int wrong = read_at(copy start);
    return first + wrong;
}
```

```text output title="output"
error: `read_at` is declared `unsafe`: calling it needs an `unsafe` block
```

## Functions that C calls

`extern "C"` in front of a function with a body makes it a function that C can call.
It takes and gives only what C passes: whole numbers, `float32` and `float64`, enums
whose variants are numbers, `ptr<T>`, and C functions as values. One that reads or
writes through the pointers it is given says `unsafe extern "C"`.

`extern function<...>` is a C function as a value: the address of its code. Here C's
`qsort` calls back into hkl:

```hkl title="sort_with_c.hkl" run
import std::io;
import std::string;

extern "C" {
    void qsort(copy ptr<uint8> base, copy uint64 count, copy uint64 size, copy extern function<int32(copy ptr<uint8>, copy ptr<uint8>)> compare);
}

unsafe extern "C" int32 ascending(copy ptr<uint8> a, copy ptr<uint8> b) {
    int32 x = (a as ptr<int32>)[0];
    int32 y = (b as ptr<int32>)[0];
    return if x < y { -1; } else if x > y { 1; } else { 0; };
}

int main() {
    mut int32[7] numbers = [5, 3, 9, 1, 7, 2, 8];
    unsafe {
        qsort((borrow numbers) as ptr<uint8>, 7, 4, ascending);
    }
    println(ref format "{numbers}");
    return 0;
}
```

```text output title="output"
[1, 2, 3, 5, 7, 8, 9]
```

A call through an `extern function<...>` needs `unsafe`. One that is null stops the
program with a message that names it, rather than jumping to address zero.

## C files in a package

`hkl.toml` says which C code belongs to a package: C files compiled together with the
program, libraries to link with, and where they are.

```toml title="hkl.toml" project="glue"
name = "glue"

[link]
sources = ["native/glue.c"]
```

```c title="native/glue.c" project="glue"
#include <stdint.h>

int32_t add_twice(int32_t a, int32_t b) {
    return 2 * (a + b);
}
```

```hkl title="main.hkl" project="glue" run
import std::io;
import std::string;

extern "C" {
    int32 add_twice(copy int32 a, copy int32 b);
}

int main() {
    int32 n = unsafe { add_twice(3, 4); };
    println(ref format "{n}");
    return 0;
}
```

```text output title="output"
14
```

For a library of C that a program uses often, the way is a package of bindings: a
package that declares the C functions, wraps them in safe types (errors as `T!E`, a
handle freed when its owner dies), and has no `unsafe` left for the code that uses it.
The examples have one: [`bindings/`](https://github.com/Hyper-Kepler-Language/examples/tree/main/libraries/bindings).

Next: [Libraries](/learn/libraries/).
