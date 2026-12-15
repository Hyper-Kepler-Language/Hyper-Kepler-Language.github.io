---
title: Borrowing and lifetimes
description: How long a ref or a borrow lives, views of text and lists, and lifetimes that are checked where a function is declared.
---

Safe hkl has no use-after-free, no double free and no aliased mutation. The borrow
checker sees to that. It runs after the type checker, one function at a time, and only
rejects programs: it never changes what a program does.

## The two rules

- While a `borrow` of a variable is alive, the variable cannot be used in any other way.
- While a `ref` of a variable is alive, the variable cannot be changed, moved or
  borrowed for changing. Any number of `ref`s may be alive together.

A borrow is alive as long as something that holds it is still going to be used: it
ends at the last use of the reference, not at the end of the block.

```hkl title="last_use.hkl" run
import std::io;
import std::string;

type Account {
    String owner;
    int balance;
}

extend Account {
    void deposit(borrow self, copy int amount) {
        self.balance += amount;
    }

    // The result refers to `self`, so it may be handed back.
    ref String owner(ref self) {
        return self.owner;
    }
}

int main() {
    mut Account savings = new Account(new String("Ada"), 100);
    ref String name = (ref savings).owner();
    println(ref name);               // the last use of `name`
    (borrow savings).deposit(5);     // so `savings` is free again
    println(ref format "{savings.balance}");
    return 0;
}
```

```text output title="output"
Ada
105
```

## Views

A `str` is a view of text and a `String` owns it; a slice `T[]` is a view of elements
that a list or an array owns. Views count as references. The view keeps what it views
from changing while the view is in use:

```hkl fails
import std::io;
import std::string;

int main() {
    mut String greeting = new String("hello");
    str view = (ref greeting).as_str();
    (borrow greeting).push_str("!");
    println(ref view);
    return 0;
}
```

```text output title="output"
error: `greeting` cannot be borrowed for changing: `view` still refers to it
```

A function may only return a reference or a view that comes from what the caller
handed in: a `ref` or `borrow` parameter, `self`, or a view passed by value.

```hkl fails
import std::string;

str name_of() {
    String s = new String("x");
    return (ref s).as_str();
}

int main() {
    return 0;
}
```

```text output title="output"
error: this returns a reference to `s`, which is gone when the function returns
```

## Lifetimes

A function keeps nothing it is given, unless its declaration says so. It may not store
what one parameter refers to in another:

```hkl fails
import std::list;

void remember(borrow List<str> seen, ref str word) {
    (borrow seen).push(copy word);
}

int main() {
    return 0;
}
```

```text output title="output"
error: `seen` would keep a reference to `word`, but a function keeps nothing it is given unless its declaration says so: give both the same lifetime, like `<a>` after the name of the function and `ref<a>` or `borrow<a>` on both
```

A lifetime is a lowercase name declared with the generic parameters. Parameters that
name the same lifetime are joined: what one refers to may be stored in the other.

```hkl title="remember.hkl" run
import std::io;
import std::list;
import std::string;

void remember<a>(borrow<a> List<str> seen, ref<a> str word) {
    (borrow seen).push(copy word);
}

ref<a> str longest<a>(ref<a> str x, ref<a> str y) {
    return if (ref x).len() > (ref y).len() { x; } else { y; };
}

int main() {
    mut List<str> seen = new List<str>();
    String text = new String("kepler");
    remember(borrow seen, (ref text).as_str());
    remember(borrow seen, "hkl");
    println(ref format "{seen}");
    println(ref longest("generic", "hkl"));
    return 0;
}
```

```text output title="output"
[kepler, hkl]
generic
```

At the call, the checker then holds the caller to it: `seen` keeps `text` borrowed for
as long as `seen` is in use, and a `text` that dies first is an error.

```hkl fails
import std::io;
import std::list;
import std::string;

void remember<a>(borrow<a> List<str> seen, ref<a> str word) {
    (borrow seen).push(copy word);
}

int main() {
    mut List<str> seen = new List<str>();
    {
        String text = new String("kepler");
        remember(borrow seen, (ref text).as_str());
    }
    println(ref format "{seen}");
    return 0;
}
```

```text output title="output"
error: `seen` would keep a reference to `text`, but `text` does not live as long
```

- A lifetime is written only where a function is declared, after `ref` or `borrow`
  (`ref<a> str`) or as an argument of a type that declares one (`Holder<a>`). Never in
  the type of a variable: the checker follows what a variable refers to by itself.
- A type with a reference in it declares a lifetime, `type Holder<a> { str name; }`,
  and a field has the lifetimes of the type it is in.
- A method of an `extend ... with` block keeps and hands back what the method of the
  interface says: calls through the interface trust that.

## What `unsafe` is for

What is behind a raw `ptr<T>` is not tracked: `unsafe` code is responsible for it.
Everything else is. See [unsafe and C](/learn/unsafe/), and
[Borrow checking](/reference/borrow-checking/) and
[Lifetimes](/reference/lifetimes/) in the reference for every rule.

Next: [Generics and interfaces](/learn/generics/).
