---
title: Packages and hkl.toml
description: Modules, imports, the three levels of visibility, packages with dependencies, and the standard library.
---

## One file is one module

`import geometry::shapes;` reads `geometry/shapes.hkl`, looked up from the root of the
package the importing file belongs to. Each file is read once.

```hkl title="app/geometry/shapes.hkl" project="app"
public type Rect {
    public int width;
    public int height;
}

public int area(ref Rect r) {
    return scale(r.width * r.height);
}

// No word: the files of this package may use it.
int scale(copy int n) {
    return n;
}

// `private`: this file only.
private int unused() {
    return 0;
}
```

```hkl title="app/main.hkl" project="app" run
import std::io;
import std::string;
import geometry::shapes;
import mathlib::stats;

int main() {
    Rect r = new Rect(3, 4);
    println(ref format "area: {area(ref r)}");
    println(ref format "also: {shapes::area(ref r)}");
    int[4] values = [3, 9, 4, 1];
    println(ref format "largest: {largest(ref values)}");
    return 0;
}
```

```text output title="output"
area: 12
also: 12
largest: 9
```

- An imported name is used directly, `area(...)`, or with the last part of the
  module's path in front, `shapes::area(...)`.
- Importing is not passed on: if `a` imports `b` and `b` imports `c`, `a` does not see
  `c` unless it imports it too.
- Names never clash between files. Where two imports bring in the same name, a plain
  use is an error that names the choices: `circles::area(2)`.
- `import geometry::shapes as geo;` names the module `geo`, and
  `import geometry::shapes::{area, Rect};` takes only the listed names.

## Three levels of visibility

```hkl
private int helper() { return 1; }   // this file only
int shared() { return 2; }           // the files of its package
public int api() { return 3; }       // every file

int main() {
    return helper() + shared() + api() - 6;
}
```

This holds for functions, types, enums, interfaces, aliases, constants, module-level
variables, namespaces, methods and fields. A name that exists but may not be used is
an error that says why: "`helper` is private to its file: remove `private` to use it
here".

## Packages

A package is a directory with a file `hkl.toml`. The package of a file is the nearest
directory above it that has one; without any, the directory of the main file is the
package. `hkl.toml` names the package and the packages it may import from, by path:

```toml title="app/hkl.toml" project="app"
name = "app"

[dependencies]
mathlib = "../mathlib"
```

```toml title="mathlib/hkl.toml" project="app"
name = "mathlib"
```

```hkl title="mathlib/stats.hkl" project="app"
public int largest(ref int[] values) {
    mut int best = copy values[0];
    for (int value in ref values) {
        if value > best {
            best = copy value;
        }
    }
    return best;
}
```

`import mathlib::stats;` then reads `stats.hkl` in the `mathlib` package, and
`import mathlib;` reads its `lib.hkl`. Another package sees only what is `public`.

- A path is relative to the package, unless it is absolute.
- A package sees its own dependencies, not those of the packages it depends on.
- A dependency is a directory. Packages have no versions, and nothing is downloaded.

`hkl.toml` also says which C code belongs to the package (`[link]`), gives a program an
icon, and makes a package a library. All of it is in [hkl.toml](/tooling/hkl-toml/).

## The standard library

`import std::text;` reads a module of the standard library. It is part of the compiler,
so nothing needs to be installed, and it is a package of its own: a program sees its
`public` declarations.

There is no prelude. A program that prints imports `std::io`, one that uses `List`
imports `std::list`, one that uses `String` imports `std::string`. Forgetting one is an
error that names the import to add:

```hkl fails
import std::io;

void greet(ref String name) {
    println(ref name);
}

int main() {
    return 0;
}
```

```text output title="output"
error: `String` is declared in a module this file does not import: add `import std::string;`
```

Only what belongs to the language itself needs no import: `Error` (behind `T!`),
`Equal` and `Ordered` (behind `==` and `<`), `Drop`, `Deepcopy`, `From`, `Zero`, the
methods of `str` (`len`, `is_empty`, `byte`), `panic`, `assert`, `size_of`,
`size_for` and `slice_of`.

The modules are listed under [Standard library](/std/).

Next: [Types, enums and errors](/learn/types/).
