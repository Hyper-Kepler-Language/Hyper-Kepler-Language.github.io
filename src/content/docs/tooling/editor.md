---
title: VS Code and the language server
description: The VS Code extension, the hkl language server, and what they do.
---

## The VS Code extension

Install **hkl** from the [Visual Studio
Marketplace](https://marketplace.visualstudio.com/items?itemName=HyperKeplerLanguage.hkl)
(`HyperKeplerLanguage.hkl`), or from the command line:

```sh
code --install-extension HyperKeplerLanguage.hkl
```

There is a package for each system (Windows, Linux, Alpine and macOS, x64 and arm64),
with that system's `hklc` and `hkl-lsp` inside. Each version of the extension comes
with the hkl release of the same version. The `.vsix` files are also attached to every
[release](https://github.com/Hyper-Kepler-Language/hkl/releases).

`clang` must be on the `PATH` to build and run, as for `hklc build`.

### What it does

| Feature | How |
|---|---|
| Errors and warnings as you type | The compiler's parser, name resolution, type checker and borrow checker, on every change. What the code generator cannot build appears as a warning. |
| Programs of several files | Imports are followed as the compiler follows them: modules of the package, of its dependencies in `hkl.toml` and of the standard library. A file that is open is read from the editor, saved or not. |
| Highlighting | A TextMate grammar colours the file at once (the same grammar colours the code on this site); the server then refines it with semantic tokens. |
| Hover | The type of the expression under the cursor, the declaration of the name, also for the standard library, and a line about a keyword such as `borrow`. |
| Go to definition | Types, variants, functions, methods, fields, parameters and generic parameters of the file and the modules it imports; on an `import`, the file it names. |
| Outline and completion | Types with fields, enums with variants, interfaces, `extend` blocks, functions; completion after `Type::` and `.`. In an `import`: the modules of the standard library, of the package and of its dependencies, and the names of a module between `{` and `}`. |
| Annotations | Code that an [annotation](/learn/annotations/) adds is shown as notes in the text, a line it skips is struck through, a field it hides is faded. Hovering the annotation lists what it did. |

### Build, run and debug

The extension carries the compiler, so the usual commands work on the `.hkl` file that
is open, with no `launch.json` or `tasks.json`:

| Key | What happens |
|---|---|
| Ctrl+Shift+B | Offers the tasks `hkl: build`, `hkl: run` and `hkl: check` for the open file. |
| Ctrl+F5 | Builds the file and runs the program in a terminal. |
| F5 | Builds with `hklc build --debug` and starts the program under a debugger: the C/C++ extension (`ms-vscode.cpptools`) or CodeLLDB (`vadimcn.vscode-lldb`). Breakpoints in `.hkl` files stop there, and stepping follows the hkl source. |

Programs are built into a `build` folder next to the main file. The same is behind the
run button in the editor title and the commands **hkl: Build File**, **hkl: Run File**
and **hkl: Debug File**.

### Settings

| Setting | Default |
|---|---|
| `hkl.compiler.path` | Empty: the compiler that comes with the extension, then one built in the hkl source tree (`build/hklc.exe`), then `hklc` on the `PATH`. |
| `hkl.server.path` | Empty: the language server that comes with the extension, then `build/hkl-lsp.exe` of the source tree, then `hkl-lsp` on the `PATH`. |

A `launch.json` entry of type `hkl` can set `program`, `args`, `cwd`, `release` and
`stopAtEntry`; a `tasks.json` entry of type `hkl` takes `command` (`build`, `run`,
`check`), `file` and `release`.

### Limits

- The server reports the first syntax error only; type errors come back once the file
  parses. Highlighting, definitions and completion keep working meanwhile.
- Go to definition does not resolve local variables, and for a method or a field it
  offers every declaration of that name.
- `hkl.toml` is read from disk: save it for a new dependency to count.
- An error inside an imported file is shown at the `import` that brings it in.

## The language server

`hkl-lsp` is in every release archive beside `hklc`. It is written in hkl, like the
compiler, and runs the compiler's own lexer, parser, name resolution, type checker and
borrow checker, so the editor reports exactly what `hklc check` reports. It speaks LSP
over standard input and output. Its source is
[hkl-lsp](https://github.com/Hyper-Kepler-Language/hkl-lsp).
