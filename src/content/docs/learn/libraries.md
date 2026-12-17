---
title: Building and loading libraries
description: An hkl package as a static or dynamic library that C calls, its C header, and libraries linked or loaded while a program runs.
---

hkl speaks C in both directions. A package can be built as a library that C, C++,
Python, a game engine or another hkl program calls; and an hkl program can link a
library of C, or load one while it runs.

Between two packages of hkl, a library is not the way: a dependency in `hkl.toml` is
simpler and safer (see [Packages](/learn/packages/)). A library is for what can call C.

## A library

A package is a library when its `hkl.toml` says so under `[package]`:

```toml title="mathlib/hkl.toml" project="mathlib"
[package]
name = "mathlib"
library = "dynamic"
```

Its exports are the `public` functions of the package that are declared `extern "C"`
with a body. They take and give what C passes: whole numbers, floats, enums with
numbers, `ptr<T>` and `extern function<...>`.

```hkl title="mathlib/lib.hkl" project="mathlib" build args="--header"
public enum Shape: int32 {
    Circle = 1,
    Square,
    Triangle = 7,
}

public type Point {
    public float64 x;
    public float64 y;
}

public extern "C" int32 triple(copy int32 value) {
    return value * 3;
}

public extern "C" int32 corners(copy Shape shape) {
    return switch by shape {
        Shape::Square   => 4,
        Shape::Triangle => 3,
        default         => 0,
    };
}

public unsafe extern "C" float64 length_squared(copy ptr<Point> point) as "mathlib_length" {
    return point[0].x * point[0].x + point[0].y * point[0].y;
}
```

```sh
hklc build mathlib/lib.hkl --header
```

That writes the library next to `lib.hkl`, named after the package the way the system
names libraries, and with `--header` its C header:

| | Windows | Linux | macOS |
|---|---|---|---|
| `"dynamic"` | `mathlib.dll`, and `mathlib.lib` to link with it | `libmathlib.so` | `libmathlib.dylib` |
| `"static"` | `mathlib.lib` | `libmathlib.a` | `libmathlib.a` |

```c title="mathlib/mathlib.h" project="mathlib" generated="mathlib/mathlib.h"
/* The exports of the library `mathlib`, written by hklc. */

#ifndef MATHLIB_H
#define MATHLIB_H

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef int32_t Shape;
#define Shape_Circle ((Shape)1)
#define Shape_Square ((Shape)2)
#define Shape_Triangle ((Shape)7)

typedef struct Point Point;

struct Point {
    double x;
    double y;
};

int32_t triple(int32_t value);
int32_t corners(Shape shape);
double mathlib_length(Point *point);

#ifdef __cplusplus
}
#endif

#endif /* MATHLIB_H */
```

- A `type` whose fields are all `public` numbers, pointers, enums with numbers or such
  types is a `struct` that C sees and hkl lays out as C does. Any other is declared
  without its fields, and C only holds a pointer to it: that is how a library hands C
  a handle, with one export that makes it and one that frees it.
- A library has no `main`. The first call of an export gives its module-level variables
  their values.
- What stops a program (an index out of range, a `panic`) stops the program the library
  is part of, with exit code 101. An export checks what C gives it before it uses it.
- Everything inside the library, the standard library and the runtime included, is
  its own: two hkl libraries in one program do not clash.

## Linking a library into an hkl program

An hkl program uses a library, of hkl or of C, by naming it under `[link]` and declaring
its functions in an `extern "C"` block:

```toml title="app/hkl.toml" project="mathlib"
name = "app"

[link]
libraries = ["mathlib"]
search = ["../mathlib"]
```

```hkl title="app/main.hkl" project="mathlib"
import std::io;
import std::string;

extern "C" {
    int32 triple(copy int32 value);
}

int main() {
    int32 nine = unsafe { triple(3); };
    println(ref format "{nine}");
    return 0;
}
```

A static library becomes part of the program. A dynamic one is looked for where the
program runs: beside it on Windows, on the paths of the system (`LD_LIBRARY_PATH`)
elsewhere.

## Loading a library while the program runs

`std::library` opens a dynamic library while the program runs, for plugins:

```hkl title="loader.hkl" project="mathlib" run
import std::io;
import std::library;
import std::string;

int! main() {
    String path = format "mathlib/{library_file_name("mathlib")}";
    Library math = Library::open(ref path)?;
    extern function<int32(copy int32)>? triple = unsafe { (ref math).find_function("triple"); };
    switch by triple {
        some call => { println(ref format "{unsafe { call(14); }}"); }
        none      => { println("mathlib has no triple"); }
    }
    return 0;
}
```

```text output title="output"
42
```

- `Library::open(path)` takes a path, or a plain name, which becomes the file that
  `library_file_name(name)` gives (`mathlib.dll`, `libmathlib.so`,
  `libmathlib.dylib`) where the system looks for libraries. It fails with a
  `LibraryError` that says what the system said.
- `find_function` gives an `extern function<...>?`, `none` if there is no such
  function. The type it is stored into says how it is called, and nothing checks that
  the library agrees, so finding it is `unsafe`, as calling it is.
- The library is closed when the `Library` dies. What was found in it is not used
  after that.

The examples repository has a whole set of these, with scripts that build and run them:
a ledger library called from C, hkl and Python, a static library with C inside, and
plugins written in hkl and in C. See [Examples](/examples/#libraries).

That is the end of the tour. The [Reference](/reference/) has every rule, and the
[Standard library](/std/) every module.

Next: [Code for several systems](/learn/targets/).
