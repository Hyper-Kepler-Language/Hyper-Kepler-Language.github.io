---
title: Passing modes
description: copy, deep, ref, borrow and move, written on every parameter and at every call, and mode blocks that set them for a whole block.
---

In C a parameter is a value or a pointer, and nothing says what the callee does with a
pointer. In hkl every parameter says how it is passed, in a word, and the call says it
again. These five words are the memory model.

| Mode | Meaning | Restriction |
|---|---|---|
| `copy` | Shallow copy; the caller keeps the original | Only types that own no resource |
| `deep` | Deep copy | The type implements `Deepcopy` |
| `ref` | Shared read-only reference | |
| `borrow` | Exclusive mutable reference | The variable must be `mut` |
| `move` | Ownership goes to the callee; the caller cannot use it afterwards | |

Rust readers: `ref` is `&`, `borrow` is `&mut`, `move` is passing by value. Keywords
instead of sigils.

```hkl title="modes.hkl" run
import std::io;
import std::list;
import std::string;

type Account {
    String owner;
    int balance;
}

void deposit(borrow Account account, copy int amount) {
    account.balance += amount;
}

int total(ref List<Account> accounts) {
    mut int sum = 0;
    for (Account a in ref accounts) {
        sum += a.balance;
    }
    return sum;
}

void close(move Account account) {
    println(ref format "closing {account.owner}");
}

int main() {
    mut Account ann = new Account(new String("Ann"), 100);
    int bonus = 5;
    deposit(borrow ann, copy bonus);     // a variable: the mode is written
    deposit(borrow ann, 10);             // a literal: no mode

    mut List<Account> accounts = new List<Account>();
    (borrow accounts).push(move ann);    // `ann` belongs to the list now
    (borrow accounts).push(new Account(new String("Bo"), 20));
    println(ref format "total: {total(ref accounts)}");

    Account cy = new Account(new String("Cy"), 0);
    close(move cy);
    return 0;
}
```

```text output title="output"
total: 135
closing Cy
```

- Every parameter declares exactly one mode. A parameter without one is a compile
  error.
- At a call the mode is required when a named variable is passed, and left out for
  literals and values made right there (`new Account(...)`, the result of a call).
- A method takes `self` with a mode too, and is called with one:
  `(borrow accounts).push(...)`, `(ref accounts).len()`.
- When the owner of a value is done with it, the value is released; a type with a
  destructor implements `Drop`. There is no garbage collector and no reference
  counting unless you ask for it ([`Shared<T>`](/reference/values-with-several-owners/)).

## What the checker says

A `String` owns memory, so a shallow copy of it would free that memory twice:

```hkl fails
import std::io;
import std::string;

void show(copy String s) {
    println(ref s);
}

int main() {
    String name = new String("hkl");
    show(copy name);
    return 0;
}
```

```text output title="output"
error: a `String` owns a resource and cannot be passed by `copy`: use `ref`, `move` or `deep`
error: a `String` owns a resource and cannot be copied: use `deep`, `move` or `ref`
```

A type is copyable when all its fields are copyable and it has no destructor. The
compiler works that out; there is no annotation.

A moved value is gone:

```hkl fails
import std::io;
import std::string;

void keep(move String s) {
    println(ref s);
}

int main() {
    String name = new String("hkl");
    keep(move name);
    println(ref name);
    return 0;
}
```

```text output title="output"
error: `name` was moved away and cannot be used any more
```

A variable is changed only if it is `mut`:

```hkl fails
import std::list;

int main() {
    List<int> numbers = new List<int>();
    (borrow numbers).push(1);
    return 0;
}
```

```text output title="output"
error: cannot borrow `numbers`: it is not declared `mut`
```

## `deep`

`deep` makes a copy of all a value owns. A type gets it by implementing `Deepcopy`,
and `auto` writes the implementation:

```hkl title="deep.hkl" run
import std::io;
import std::list;
import std::string;

type Player {
    String name;
    List<int> scores;
}

extend Player with Deepcopy auto;

int main() {
    Player ann = new Player(new String("Ann"), List<int>::filled(2, 10));
    mut Player again = deep ann;
    (borrow again.scores).push(7);
    println(ref format "{(ref ann.scores).len()} and {(ref again.scores).len()}");
    return 0;
}
```

```text output title="output"
2 and 3
```

A parameter that the function owns (`move`, `copy` or `deep`) can be `mut` after its
mode, `int count(move mut List<int> numbers)`: the function may change it, and the
caller sees nothing of that.

## Mode blocks

Writing the mode at every use can be noise in code that does one thing to many
variables. A `mode` block gives variables a default mode for a whole block:

```hkl title="mode_blocks.hkl" run
import std::io;
import std::string;

type Account {
    int balance;
}

void deposit(borrow Account account, copy int amount) {
    account.balance += amount;
}

int total(ref Account first, ref Account second) {
    return first.balance + second.balance;
}

int main() {
    mut Account savings = new Account(100);
    mut Account wallet = new Account(20);
    int bonus = 5;

    mode ref {
        println(ref format "together: {total(savings, wallet)}");
    }

    mode borrow (savings, wallet) {
        mode copy (bonus) {
            deposit(savings, bonus);
            deposit(wallet, bonus);
            int snapshot = total(ref savings, ref wallet);   // an explicit mode wins
            println(ref format "after the bonus: {snapshot}");
        }
    }
    return 0;
}
```

```text output title="output"
together: 120
after the bonus: 130
```

- Without a list the block covers every variable; with a list, only those named.
- Blocks nest. The innermost block that covers a variable decides its mode.
- An explicit mode always wins over the block.

The block mode applies to every mention of a covered variable, the target of an
assignment included. So `mode copy { a = b + 1; }` assigns to a copy of `a`, and the
compiler warns:

```hkl title="warning.hkl"
int main() {
    mut int a = 1;
    int b = 2;
    mode copy {
        a = b + 1;
    }
    return a;
}
```

```text output title="output"
warning: this assigns to a copy, which is dropped right away: the variable itself does not change
```

Next: [Borrowing and lifetimes](/learn/borrowing/).
