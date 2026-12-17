---
title: Binding a C library
description: A package that makes a C library safe to use from hkl, made with hklc bind, for every system, and checked in CI.
---

A binding is a package of hkl in front of a library of C. It has two layers:

- **The raw layer**, `raw.hkl`: every function, type and constant of the header, as hkl
  declares it. `hklc bind` writes it. Its functions are called in `unsafe`, since
  nothing about a C header says who owns what.
- **The safe layer**, `lib.hkl`: what programs use. It is written by hand, and it is
  where the rules of the library become types: what must be closed, what can fail, how
  long a pointer is good.

[`common-sqlite3`](https://github.com/Hyper-Kepler-Language/common-sqlite3) is the
example on this page. The
[packages repository](https://github.com/Hyper-Kepler-Language/packages) has more, all
made this way.

## Start

Make a directory for the package and bind the header in it:

```
hklc bind c/sqlite3.h -o . --check
```

- `-o .` writes into the directory you are in: `raw.hkl`, and the first time also
  `hkl.toml` and a start of `lib.hkl`. Running it again makes only `raw.hkl` anew.
- `-I <directory>` and `-D <macro>` are for the C compiler, as clang takes them. A header
  that includes others needs the `-I` that its own build uses.
- `--check` builds one program of C and one of hkl that print the size of every struct
  and where each field is, and compares them: "23 structs compared with C: 0 differ".
  A layout that is off by one byte reads the wrong memory, so let it check.

What it writes is what the header says, in hkl. A few lines of it:

```hkl title="sqlite3/raw.hkl" project="sqlite3"
// struct sqlite3, typedef sqlite3
// C does not show its fields: it is only used through a `ptr`.
public type Sqlite3 {
}

public const int32 sqlite_ok = 0;   // SQLITE_OK

public type Sqlite3_callback = extern function<int32(copy ptr<uint8>, copy int32, copy ptr<ptr<uint8>>, copy ptr<ptr<uint8>>)>;

public extern "C" {
    int32 sqlite3_open(copy ptr<uint8> filename, copy ptr<ptr<Sqlite3>> ppDb);
    int32 sqlite3_close(copy ptr<Sqlite3> arg1);
    int32 sqlite3_exec(copy ptr<Sqlite3> arg1, copy ptr<uint8> sql, copy Sqlite3_callback callback, copy ptr<uint8> arg4, copy ptr<ptr<uint8>> errmsg);
    ptr<uint8> sqlite3_errmsg(copy ptr<Sqlite3> arg1);
}
```

What hkl cannot declare, such as a function that takes a `va_list`, is listed at the end
of `raw.hkl` with the reason.

### The C code

A library that comes as a few C files can be built with the package, so nobody has to
install it. `sqlite3.c` is in `c/`, and `hkl.toml` names it:

```toml title="sqlite3/hkl.toml" project="sqlite3"
[package]
name = "sqlite3"
version = "0.1.1"

[link]
sources = ["c/sqlite3.c"]
```

For a library that systems install, link it instead: `libraries = ["SDL3"]`.

## One file for each system

A header is not the same on every system. C's `long` has 32 bits on Windows and 64 on
Linux, and `char` has a sign on x64 but not on arm64 Linux. So a raw layer is made for
one target, and a package for several systems has one for each:

```
raw.windows-x64.hkl
raw.linux-x64.hkl
raw.linux-arm64.hkl
```

`import raw;` in `lib.hkl` takes the one for the system the program is built for. Make
each on its own system, named with `--target`, so that `--check` can run:

```
hklc bind c/sqlite3.h -o . --target x86_64-linux-gnu --check
```

The targets are `x86_64-pc-windows-msvc`, `x86_64-linux-gnu`, `aarch64-linux-gnu` and
the like. A C enum is the same type of number on every system, so one `lib.hkl` passes
the constants of the header to C everywhere, without a cast.

## The safe layer

`lib.hkl` is written by hand. These are the rules that make it safe:

**Whatever C opens has an owner that closes it.** A type with a private pointer, and
`Drop` that calls the function to close. The field is private, so a program cannot copy
the pointer out and use it after its owner is gone. If one thing lives in another, a
statement in a connection for example, the inner type holds a `ref` to the outer one;
then the borrow checker refuses to let the outer one go first.

**A failure is a value, not a number to remember.** Every C call that can fail gives a
`T!E`, with the code and the message C has for it.

**Text from C is copied.** C says how long a text stays in its documentation, and most
often not long. Copy it into a `String` at once, and free what C wants freed. A text
given to C is made with `hkl_c_string`, which ends it with a zero, and given back with
`hkl_c_string_free`.

**Keep `unsafe` small.** Each `unsafe` block is a promise that this one call is right.
Around the whole function it would promise for code that does not need it.

With those rules, a small safe layer:

```hkl title="sqlite3/lib.hkl" project="sqlite3"
// The package `sqlite3`: the safe layer over the C library, what programs use.
import std::string;
import raw;

public type SqlError {
    public int32 code;
    public String message;
}

// An open database. It is closed when it dies.
public type Database {
    ptr<Sqlite3> handle;
}

extend Database with Drop {
    void drop(borrow self) {
        unsafe { sqlite3_close(copy self.handle); }
    }
}

// The error C reports for this connection, with its message copied.
private SqlError error_of(copy ptr<Sqlite3> handle, copy int32 code) {
    mut String message = new String("");
    ptr<uint8> said = unsafe { sqlite3_errmsg(copy handle); };
    mut int i = 0;
    while said != null<uint8> && unsafe { said[i] != 0; } {
        (borrow message).push_byte(unsafe { copy said[i]; });
        i += 1;
    }
    return new SqlError(copy code, move message);
}

extend Database {
    // Opens the database in the file at `path`; ":memory:" is one in memory.
    public Database!SqlError open(ref str path) {
        ptr<uint8> name = unsafe { hkl_c_string(ref path); };
        mut ptr<Sqlite3> handle = null<Sqlite3>;
        int32 code = unsafe { sqlite3_open(copy name, (borrow handle) as ptr<ptr<Sqlite3>>); };
        unsafe { hkl_c_string_free(copy name); }
        if code != sqlite_ok {
            SqlError failed = error_of(copy handle, copy code);
            unsafe { sqlite3_close(copy handle); }
            return failed;
        }
        return Database { handle = copy handle; };
    }

    // Runs statements that give no rows.
    public void!SqlError execute(ref self, ref str sql) {
        ptr<uint8> text = unsafe { hkl_c_string(ref sql); };
        int32 code = unsafe { sqlite3_exec(copy self.handle, copy text, null<uint8> as Sqlite3_callback, null<uint8>, null<ptr<uint8>>); };
        unsafe { hkl_c_string_free(copy text); }
        if code != sqlite_ok {
            return error_of(copy self.handle, copy code);
        }
        return;
    }
}
```

A program then has nothing to get wrong:

```hkl title="app/main.hkl" project="sqlite3"
import std::io;
import std::string;
import sqlite3;

void!SqlError run() {
    Database db = Database::open(":memory:")?;
    (ref db).execute("create table planets (name text, moons integer)")?;
    return;
}   // the database is closed here, and on every error before

int main() {
    switch by run() {
        ok => { println("done"); }
        error failed => { eprintln(ref format "sqlite error {failed.code}"); }
    }
    return 0;
}
```

```toml title="app/hkl.toml" project="sqlite3"
[package]
name = "app"

[dependencies]
sqlite3 = "../sqlite3"
```

Everything else is an ordinary package: documentation comments, examples in `examples/`,
tests in files named `_test.hkl`. Leave what you are not sure about in the raw layer; a
program that needs it can still call it in `unsafe`.

## Check it on every system

A binding is right on a system only if it was made there. Let CI make each raw layer
again, on its own system, and fail if it differs from the one in the repository:

```yaml
jobs:
  test:
    strategy:
      matrix:
        include:
          - { runner: windows-latest, system: windows-x64, triple: x86_64-pc-windows-msvc }
          - { runner: ubuntu-24.04, system: linux-x64, triple: x86_64-linux-gnu }
          - { runner: ubuntu-24.04-arm, system: linux-arm64, triple: aarch64-linux-gnu }
    runs-on: ${{ matrix.runner }}
    steps:
      - uses: actions/checkout@v7
      # install hklc here, see "Install"
      - shell: bash
        run: |
          hklc bind c/sqlite3.h -o . --target ${{ matrix.triple }} --check
          git diff --exit-code -I '^// C compiler:' -- 'raw.*.hkl'
      - shell: bash
        run: hklc check lib.hkl && cd examples/planets && hklc run main.hkl
```

The complete workflow, with the install steps and the raw layer uploaded as an artifact
for a new system, is
[`common-sqlite3/.github/workflows/ci.yml`](https://github.com/Hyper-Kepler-Language/common-sqlite3/blob/main/.github/workflows/ci.yml).
On your own machine, `hklc check --target x86_64-linux-gnu lib.hkl` checks `lib.hkl`
against the raw layer of another system; nothing is linked, so it works anywhere.
`hklc check --all-targets lib.hkl` goes through all of them and names the systems the
package has no raw layer for.

## Publish it

A tag `v0.1.0` that matches `version` in `hkl.toml` is a version others can use:

```toml
[dependencies]
sqlite3 = { git = "https://github.com/Hyper-Kepler-Language/common-sqlite3", version = "0.1" }
```

or with `hklc import git:https://github.com/you/your-binding`. See
[Packages](/learn/packages/).
