---
title: Annotations
description: Data on declarations, checks and code that an annotation adds while the program is compiled, and hklc expand to see the result.
---

An annotation is written `@name` on a declaration. You declare your own, and there are
three things it can do, each building on the one before: carry data, check the place it
is written on, and change the program.

## Data on a declaration

An annotation has parameters with types and defaults, and says after `on` where it may
stand: on a `variable`, a `field`, a `type`, a `variant` of an enum or a `function`. Code written by `auto` (see
[Generics and interfaces](/learn/generics/)) reads it:

```hkl title="labels.hkl" run
import std::io;
import std::string;

annotation label(str text = "", bool hidden = false) on field;

interface Describe {
    String describe(ref self);

    auto String describe(ref self) {
        mut String out = new String("");
        for field in self {
            if !(field has label && field.label.hidden) {
                str name = if field has label { field.label.text; } else { field.name; };
                (borrow out).push_str(ref format "{name}: {field.value}\n");
            }
        }
        return out;
    }
}

type Account {
    @label("Name") String owner;
    @label(hidden = true) int internal_id;
    int balance;
}

extend Account with Describe auto;

int main() {
    Account account = new Account(new String("Ann"), 4711, 250);
    print(ref (ref account).describe());
    return 0;
}
```

```text output title="output"
Name: Ann
balance: 250
```

Values are checked where they are written: a wrong type, an unknown parameter or a
place that is not in the `on` list is an error. [`@json`](/learn/json/) of the standard
library works this way.

## Checking the place

With a body, an annotation runs code while the program is compiled. `annotate` gets a
`Meta` that describes the place, and can refuse it:

```hkl title="checked.hkl" fails
import std::list;
import std::meta;
import std::string;

annotation small(int most = 3) on type {
    compile void annotate(ref Meta m) {
        int count = (ref m.type.fields).len();
        if count > m.values.most {
            (ref m).error(ref format "`{m.type.name}` has {count} fields, and {m.values.most} are allowed");
        }
    }
}

@small(most = 2)
type Point {
    int x;
    int y;
    int z;
}

int main() {
    return 0;
}
```

```text output title="output"
error: `@small`: `Point` has 3 fields, and 2 are allowed
```

`annotate` is [`compile`](/learn/compile-time/) code: it can compute anything, and reach
nothing outside the compiler.

## Changing the program

`code { ... }` is a piece of hkl, and `$(...)` puts a name or a value into it. This
annotation shows a variable after every change:

```hkl title="watch.hkl" run
import std::io;
import std::list;
import std::meta;
import std::string;

annotation watch on variable {
    compile void annotate(ref Meta m) {
        for (Use use in ref m.variable.changes) {
            (ref use).after(code {
                println(ref format "{$(m.variable.name)} is {$(m.variable)}");
            });
        }
    }
}

int main() {
    @watch mut int lives = 3;
    lives -= 1;
    lives = 0;
    return 0;
}
```

```text output title="output"
lives is 3
lives is 2
lives is 0
```

What an annotation can do:

| On | Call | What happens |
|---|---|---|
| a use of a variable | `(ref use).after(code)`, `.before(code)` | statements after or before that line |
| | `(ref use).skip()` | that line is left out |
| a function | `(ref m.function).on_entry(code)` | runs first |
| | `(ref m.function).on_exit(code)` | runs however the function ends, also at a `return` or a `?` |
| | `(ref m.function).wrap(code)` | puts code around the body, which stands at `$(m.function.body)` |
| a type | `(ref m.type).add_method(code)` | a method more |
| | `(ref m.type).hide(ref field)` | a field less |
| anything | `(ref m).add_declaration(code)` | a declaration beside it |

### Several on one place

They are applied nearest first. Here `@retry` goes around the body, and `@timed` around
all of that, so it counts every attempt:

```hkl title="order.hkl" run
import std::io;
import std::meta;
import std::string;

mut int steps = 0;

annotation retry(int times) on function {
    compile void annotate(ref Meta m) {
        (ref m.function).wrap(code {
            for (int attempt in 0..$(m.values.times)) {
                $(m.function.body)
            }
        });
    }
}

annotation timed on function {
    compile void annotate(ref Meta m) {
        (ref m.function).on_entry(code { int before = copy steps; });
        (ref m.function).on_exit(code {
            println(ref format "{$(m.function.name)} took {steps - before} steps");
        });
    }
}

@timed
@retry(times = 3)
void load() {
    steps += 1;
}

int main() {
    load();
    return 0;
}
```

```text output title="output"
load took 3 steps
```

## Nothing happens unseen

- The `@name` stands where it acts, and only there.
- `hklc expand file.hkl` prints the program as it is built, with everything that
  annotations added and without what they left out.
- The [editor](/tooling/editor/) shows added code as notes in the text, strikes through
  skipped lines and fades hidden fields.
- Added code is checked like code you wrote: types, modes and borrows. A message says
  where it comes from: "in what `@watch` adds after line 19: ...". So an annotation
  cannot make a program unsafe.

Everything `Meta` describes is in [`std::meta`](/std/meta/), and the rules in full in
the [reference](/reference/annotations/).

Next: [Reading and writing JSON](/learn/json/).
