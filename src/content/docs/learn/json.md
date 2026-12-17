---
title: Reading and writing JSON
description: Types written as JSON and read back with one line, keys and skipped fields with @json, and errors that name the place.
---

## A type as JSON

`extend Settings with Json auto;` writes the code that turns a `Settings` into JSON and
back. `@json` on a field changes its key, or leaves the field out:

```hkl title="settings.hkl" run
import std::io;
import std::json;
import std::list;
import std::string;

type Upstream {
    String host;
    uint16 port;
    int? weight;                    // may be missing: then `none`
}

type Settings {
    @json(name = "listen-port") uint16 port;
    List<Upstream> upstreams;
    @json(skip = true) int requests_served;
}

extend Upstream with Json auto;
extend Settings with Json auto;

void!JsonReadError show(ref str text) {
    Settings settings = json_decode(ref text)?;
    ref Upstream first = ref settings.upstreams[0];
    println(ref format "port {settings.port}, then {first.host}, weight {(ref first.weight).or(1)}");
    println(ref json_encode(ref settings));
    return;
}

int main() {
    str[2] files = [
        "{\"listen-port\": 8080, \"upstreams\": [{\"host\": \"10.0.0.1\", \"port\": 9000}]}",
        "{\"listen-port\": 8080, \"upstreams\": [{\"host\": \"10.0.0.1\", \"port\": \"9000\"}]}",
    ];
    for (str text in ref files) {
        switch by show(ref text) {
            ok => {}
            error why => { println(ref format "error: {why}"); }
        }
    }
    return 0;
}
```

```text output title="output"
port 8080, then 10.0.0.1, weight 1
{"listen-port":8080,"upstreams":[{"host":"10.0.0.1","port":9000,"weight":null}]}
error: `upstreams[0].port`: expected a whole number, found a text
```

`json_decode` reads into the type it is wanted as, and `json_encode` gives a `String`.

## Enums

An enum is written as the name of its variant. One that carries something is an object
with that name as its key:

```hkl title="enums.hkl" run
import std::io;
import std::json;
import std::string;

enum Level {
    Quiet = 0,
    @json(name = "errors-only") Errors,
    Everything,
}

enum Target {
    Console,
    String File,
}

extend Level with Json auto;
extend Target with Json auto;

int main() {
    println(ref json_encode(ref Level::Errors));
    println(ref json_encode(ref Target::Console));
    println(ref json_encode(ref Target::File(new String("server.log"))));
    switch by json_decode::<Level>("\"loud\"") {
        ok level => {}
        error why => { println(ref format "error: {why}"); }
    }
    return 0;
}
```

```text output title="output"
"errors-only"
"Console"
{"File":"server.log"}
error: "loud" is no variant of `Level`: it is `Quiet`, `errors-only` or `Everything`
```

Reading a type starts from its zero. So an enum that is a field needs a variant numbered
0, like `Quiet = 0` here; one whose variants carry something is a `T?` or stands in a
`List`.

## What is checked

While the program is compiled:

- every field has a type that JSON can hold, or is skipped;
- no two fields have the same key.

While it reads, each of these is an error that names the place:

- a key that is missing, unless the field is a `T?`;
- a key that is none of the fields, so that a misspelt setting is not lost without a
  word. `@json(ignore_unknown_keys = true)` on the type allows them;
- a value of the wrong kind, and a number that does not fit its type.

## JSON of any shape

Without a type for it, `json_parse` gives a `JsonValue` to look into:

```hkl title="any.hkl" run
import std::io;
import std::json;
import std::string;

int main() {
    switch by json_parse("{\"user\": {\"name\": \"Ann\", \"age\": 41}}") {
        some value => {
            println(json_text(json_path(ref value, "user.name")));
            println(ref format "{json_int(json_path(ref value, "user.age"))}");
            println(ref format "{json_int(json_path(ref value, "user.height"))}");
        }
        none => { println("this is not JSON"); }
    }
    return 0;
}
```

```text output title="output"
Ann
41
0
```

What is not there gives an empty text, 0 or `false`. `json_try_parse` says where a text
is not JSON, instead of giving `none`.

All of it is in [`std::json`](/std/json/).

Next: [Tasks](/learn/tasks/).
