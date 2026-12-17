---
title: Generics and interfaces
description: Generic functions and types bounded by interfaces, compiled once per type; values of an interface, looked up at run time; auto implementations.
---

## Interfaces

`interface` declares a set of methods (Rust's trait, Go's interface). `extend ... with`
implements one for a type.

```hkl title="interfaces.hkl" run
import std::io;
import std::list;
import std::string;

interface Shape {
    int area(ref self);
    void grow(borrow self, copy int amount);
}

type Square {
    int side;
}

type Label {
    String text;
    int height;
}

extend Square with Shape {
    int area(ref self) { return self.side * self.side; }
    void grow(borrow self, copy int amount) { self.side += amount; }
}

extend Label with Shape {
    int area(ref self) { return (ref self.text).len() * self.height; }
    void grow(borrow self, copy int amount) { self.height += amount; }
}

// Compiled once for every type it is used with; the calls are direct.
int doubled<T: Shape>(ref T shape) {
    return (ref shape).area() * 2;
}

// Compiled once; the method is looked up in a table that travels with the value.
int measure(ref Shape shape) {
    return (ref shape).area();
}

int main() {
    Square sq = new Square(3);
    println(ref format "{doubled(ref sq)} {measure(ref sq)}");

    mut List<heap<Shape>> shapes = new List<heap<Shape>>();
    (borrow shapes).push(heap new Square(2));
    (borrow shapes).push(heap new Label(new String("abcd"), 2));
    for (borrow heap<Shape> s in borrow shapes) {
        (borrow s).grow(1);
    }
    for (ref heap<Shape> s in ref shapes) {
        switch by s {
            Square square => { println(ref format "a square of {square.side}: {measure(ref s)}"); }
            default       => { println(ref format "something else: {measure(ref s)}"); }
        }
    }
    return 0;
}
```

```text output title="output"
18 9
a square of 3: 9
something else: 12
```

This is the choice between the two ways to write code for many types:

- A **generic parameter** with a bound, `<T: Shape>`, is compiled once per type
  (monomorphised) and calls directly.
- A **value of an interface**, behind `heap`, `ref` or `borrow` (`heap<Shape>`,
  `ref Shape`), is compiled once and looks the method up while the program runs. On
  its own an interface has no size, so it is not a type of a variable.

A `switch by` over a value of an interface asks which type is behind it. It needs a
`default` arm, since any file can add a type that implements the interface.

## Generic functions and types

```hkl title="generics.hkl" run
import std::io;
import std::string;

type Pair<A, B> {
    A first;
    B second;
}

extend<A: Deepcopy, B: Deepcopy> Pair<A, B> {
    Pair<B, A> swapped(ref self) {
        return new Pair<B, A>(deep self.second, deep self.first);
    }
}

// `Ordered` is built in, behind `<`; the numbers have it.
T max<T: Ordered>(copy T a, copy T b) {
    return if a < b { b; } else { a; };
}

int main() {
    Pair<String, int> entry = new Pair<String, int>(new String("one"), 1);
    Pair<int, String> turned = (ref entry).swapped();
    println(ref format "{turned.first} {turned.second}");
    println(ref format "{max(3, -7)} {max::<float>(0.25, 0.5)}");
    return 0;
}
```

```text output title="output"
1 one
3 0.5
```

- Explicit generic arguments on a function need `::<`: `max::<float>(...)`.
- A generic parameter can be a number: `type Lanes<T, const int count> { ... }`, used
  as `Lanes<float32, 4>`.
- `extend` also gives methods to the shapes that are built in: `extend<T> T? { ... }`,
  `extend<T: Add> T[] { ... }`, tuples.

## Built-in interfaces and `auto`

`Drop` (the destructor), `Deepcopy` (enables `deep`), `From<E>` (error conversion for
`?`), `Zero`, `Equal` and `Ordered` (behind `==` and `<`), and `Add`, `Sub`, `Mul`,
`Div`, `Rem` and `Neg` (behind the operators) are built in. `Show` of `std::string` is
what `format` calls, and `Hash` of `std::map` is what a `Map` key needs.

`extend T with I auto;` asks the compiler to write the implementation from the fields:

```hkl title="auto.hkl" run
import std::io;
import std::string;

type Vec2 {
    int x;
    int y;
}

extend Vec2 with Show auto;

extend Vec2 with Add {
    Vec2 add(ref self, ref Vec2 other) {
        return new Vec2(self.x + other.x, self.y + other.y);
    }
}

type Resource {
    int id;
}

extend Resource with Drop {
    void drop(borrow self) {
        println(ref format "released {self.id}");
    }
}

int main() {
    Vec2 a = new Vec2(1, 2);
    Vec2 b = new Vec2(10, 20);
    println(ref format "{a + b}");
    {
        Resource r = new Resource(7);
    }
    println("done");
    return 0;
}
```

```text output title="output"
Vec2 { x: 11 y: 22 }
released 7
done
```

An interface of your own can have an `auto` version of its methods too: it says what
to do for every field (`for field in self { ... }`), and the compiler writes the
method per type, with direct calls. See
[`auto` for your own interfaces](/reference/auto-for-your-own-interfaces/).

## Function values and closures

A function is a value of type `function<Result(mode Type, ...)>`. A closure lists what
it captures after `with`, each with a mode; nothing is captured silently, and nothing
is allocated:

```hkl title="closures.hkl" run
import std::io;
import std::string;

int apply(copy function<int(copy int)> f, copy int value) {
    return f(copy value);
}

int twice(copy int n) {
    return n * 2;
}

int main() {
    int offset = 5;
    mut int calls = 0;
    function<int(copy int)> chosen = twice;
    int a = apply(copy chosen, 4);
    int b = apply(function int(copy int x) with (copy offset, borrow calls) {
        calls += 1;
        return x + offset;
    }, 4);
    println(ref format "{a} {b} {calls}");
    return 0;
}
```

```text output title="output"
8 9 1
```

A closure that captures something cannot leave the function that made it, unless it
is made with `heap`, which owns what it captures. See
[Function values](/reference/function-values/).

## The variants of an enum

An `auto` method can also go through the variants of an enum, with `for variant in type`.
`std::variants` is written that way. It gives every variant, and the one with a name:

```hkl title="variants.hkl" run
import std::io;
import std::list;
import std::string;
import std::variants;

enum Level { Quiet, Errors, Everything }

extend Level with Variants auto;

int main() {
    for (Level level in ref Level::variants()) {
        println((ref level).variant_name());
    }
    println(ref format "{(ref Level::variant_named("Loud")).is_some()}");
    return 0;
}
```

```text output title="output"
Quiet
Errors
Everything
false
```

Next: [Work done while compiling](/learn/compile-time/).
