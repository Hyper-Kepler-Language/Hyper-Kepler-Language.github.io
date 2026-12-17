---
title: Environment variables
description: The environment variables that hklc and the programs it builds read.
---

| Variable | Read by | What it does |
|---|---|---|
| `HKL_STD` | `hklc` | A directory to read the standard library from, instead of the copy inside the compiler. For trying a change of [hkl-stdlib](https://github.com/Hyper-Kepler-Language/hkl-stdlib) without building the compiler anew. |
| `HKL_CC` | `hklc` | Another compiler that reads LLVM IR and C, used instead of clang: `HKL_CC="zig cc"`. With zig, `--target` can build for any system from any other. |
| `HKL_CACHE` | `hklc` | The directory of the cache of compiled units. Else `%LOCALAPPDATA%\hkl\cache` on Windows and `$XDG_CACHE_HOME/hkl` or `~/.cache/hkl` elsewhere. |
| `HKL_NO_CACHE` | `hklc` | Set to anything but `0`: compile every unit and leave the cache alone, as `--no-cache` does. |
| `HKL_COMMON` | `hklc` | What `hklc import name` puts in front of the name to get the address of a common package. Else `https://github.com/Hyper-Kepler-Language/common-`. |
| `HKL_LLVM_POINTERS` | `hklc` | `opaque` or `typed`: the form of pointers in the IR. Without it, `hklc` asks clang: `ptr` from LLVM 15 on, `i8*` before. |
| `HKL_LEAK_CHECK` | programs | Set: a program that ends with memory it allocated and never freed says so and exits with code 102. It counts what `heap`, `List` and `String` allocate, not what a program takes from C itself. `hklc test` then fails a test that leaks. A library does not check. |
| `HKL_THREADS` | programs | The number of threads that an `invoke for` splits its loop over. Else the number of processors of the machine. |

```sh
HKL_STD=~/src/hkl-stdlib hklc run program.hkl
HKL_LEAK_CHECK=1 hklc test
HKL_CC="zig cc" hklc build --target x86_64-linux-musl program.hkl -o program
```

The install scripts read `HKL_VERSION`, `HKL_INSTALL`, `HKL_NO_MODIFY_PATH` and
`HKL_UNINSTALL`: see [Install](/learn/install/#settings).
