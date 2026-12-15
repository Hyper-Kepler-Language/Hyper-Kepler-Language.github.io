---
title: Types, enums and errors
description: Types with fields and methods, enums whose variants carry values, switch by, T? instead of null and T!E instead of exceptions.
---

## Types and methods

```hkl title="vectors.hkl" run
import std::io;
import std::string;

type Vec2 {
    float32 x;
    float32 y;
}

extend Vec2 {
    float32 length_squared(ref self) {
        return self.x * self.x + self.y * self.y;
    }

    void scale(borrow self, copy float32 factor) {
        self.x *= factor;
        self.y *= factor;
    }
}

int main() {
    mut Vec2 v = new Vec2(3.0, 4.0);
    println(ref format "{(ref v).length_squared()}");
    (borrow v).scale(2.0);
    println(ref format "{v.x}, {v.y}");
    return 0;
}
```

```text output title="output"
25
6, 8
```

- Declarations are type first, as in C: `float32 x;`, `float32 length_squared(...)`.
- Variables cannot change unless they are `mut`.
- `new Vec2(3.0, 4.0)` calls the constructor. A type without one gets an automatic
  constructor that takes its fields in order. `new` has nothing to do with allocation:
  `v` is on the stack.
- `extend` gives a type methods. A method says how it takes `self`, like any parameter:
  `ref self` reads it, `borrow self` may change it. The call says it too:
  `(borrow v).scale(2.0)`.
- Type names start with an uppercase letter; values, functions and modules start
  lowercase. The built-in types are full words: `int8` to `int64`, `uint8` to
  `uint64`, `float16`, `float32`, `float64`, `bool`, `char`. `int` is `int64` and
  `float` is `float64`. Nothing narrows on its own; `as` converts.

A constructor of your own is a function named `new` in an `extend` block. It may fail,
and it builds the value field by field:

```hkl title="memory.hkl"
type Buffer {
    int size;
    int used;
}

extend Buffer {
    Buffer! new(copy int size) {
        if size <= 0 {
            return Error::InvalidArgument;
        }
        return Buffer { size = copy size; used = 0; };
    }
}

int! main() {
    Buffer b = new Buffer(1024)?;
    return b.used;
}
```

## Enums

A variant of an enum can carry values. The type of what it carries comes first, as in
a declaration:

```hkl title="shapes.hkl" run
import std::io;
import std::string;

enum Shape {
    float32 Circle,
    (float32, float32) Rect,
    Empty,
}

float32 area(ref Shape s) {
    return switch by s {
        Shape::Circle r       => 3.0 * r * r,
        Shape::Rect (w, h)    => w * h,
        Shape::Empty          => 0.0,
    };
}

int main() {
    Shape[3] shapes = [Shape::Circle(1.0), Shape::Rect(2.0, 3.0), Shape::Empty];
    for (Shape s in ref shapes) {
        println(ref format "{area(ref s)}");
    }
    return 0;
}
```

```text output title="output"
3
6
0
```

`switch by` must cover every variant, or have a `default` arm. Patterns nest:
`some 4`, `ok Shape::Empty`, `Tree::Branch (Tree::Leaf a, right)`. A `switch by` is an expression,
and so is a block: its value is the value of its last statement.

An enum whose variants carry nothing can number them, as C does, and so be the type of
a C enum:

```hkl title="status.hkl" run
import std::io;
import std::string;

enum Status: uint8 { Ok = 0, NotReady = 1, Timeout, Failed = 200 }

int main() {
    int code = Status::Timeout as int;
    Status? found = 200 as Status?;
    println(ref format "{code} {found == Status::Failed}");
    return 0;
}
```

```text output title="output"
2 true
```

## No null: `T?`

A value that may be missing is a `T?`: a `T`, or `none`. There is no null; only a raw
`ptr<T>` can point at nothing.

```hkl title="optional.hkl" run
import std::io;
import std::string;

int? first_even(ref int[] numbers) {
    for (int n in ref numbers) {
        if n % 2 == 0 {
            return n;
        }
    }
    return none;
}

int main() {
    int[3] odd = [1, 3, 5];
    int[3] mixed = [1, 4, 5];
    switch by first_even(ref mixed) {
        some n => { println(ref format "found {n}"); }
        none   => { println("none"); }
    }
    println(ref format "{first_even(ref odd).or(-1)}");
    return 0;
}
```

```text output title="output"
found 4
-1
```

`or(fallback)` gives the value or the fallback; `is_some()` and `is_none()` ask.

## No exceptions: `T!E`

A function that can fail returns a `T!E`: a `T`, or an error `E`. `T!` alone means the
error is the built-in enum `Error` (`NotFound`, `InvalidArgument`, `Io`, ...). Postfix
`?` hands a failure on to the caller.

```hkl title="errors.hkl" run
import std::io;
import std::string;
import std::text;

enum ConfigError {
    String BadNumber,
    Error File,
}

// `?` turns an `Error` into a `ConfigError` with this; `auto` writes it.
extend ConfigError with From<Error> auto;

int!ConfigError parse(ref str text) {
    switch by parse_int(trim(ref text)) {
        some n => { return n; }
        none   => { return ConfigError::BadNumber(format "`{text}` is not a number"); }
    }
}

int! lookup(copy int key) {
    if key < 0 {
        return Error::NotFound;
    }
    return key * 10;
}

int!ConfigError scaled(ref str text) {
    int n = parse(ref text)?;
    return lookup(copy n)?;
}

int main() {
    str[3] inputs = [" 4 ", "four", "-1"];
    for (str input in ref inputs) {
        switch by scaled(ref input) {
            ok value                         => { println(ref format "{value}"); }
            error ConfigError::BadNumber why => { println(ref why); }
            error ConfigError::File e        => { println(ref format "failed: {e}"); }
        }
    }
    return 0;
}
```

```text output title="output"
40
`four` is not a number
failed: NotFound
```

- `T?` is short for `failable<T>`, `T!E` for `errorable<T, E>`, and `T!` for
  `errorable<T, Error>`.
- Where `?` crosses from one error type to another, the target implements the built-in
  interface `From<E>`. Without it, the mismatch is a compile error.
- `or`, `ok()` and `error()` work on a `T!E` too: `load(path).or(5)`.

## Zero

A value that the program does not give is zero: a field left out when a value is built
field by field, every field of `new T()`, a variable read before it is set. The
compiler says so each time with an info. A type whose zero would be wrong, such as a
`heap<T>` (which always points at a value) or a `T!`, has none, and leaving one out
is an error that says why. See [Zero](/reference/zero/).

Next: [Passing modes](/learn/modes/).
