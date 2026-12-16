#!/bin/sh
# Installs hkl on Linux and macOS: hklc, the compiler, and hkl-lsp, the language
# server for editors.
#
#   curl -fsSL https://hyper-kepler-language.github.io/install.sh | sh
#
# What it does:
#
#   1. finds the archive of the newest release for this system and processor
#      (Linux or macOS, x64 or arm64) on GitHub;
#   2. downloads it with curl (or wget) and checks it against the SHA256SUMS of the
#      release, and stops if they differ;
#   3. puts hklc and hkl-lsp into ~/.hkl/bin, replacing what was there, so running
#      it again upgrades;
#   4. adds ~/.hkl/bin to PATH with one line in ~/.profile, ~/.bashrc, ~/.bash_profile
#      and ~/.zshrc (the last three where they exist; ~/.zshrc also where zsh is the
#      shell), and a file in fish's conf.d where fish is used;
#   5. says whether clang, which hklc builds programs with, is installed.
#
# Settings, as environment variables (put them after the `|`: `| HKL_VERSION=0.4.0 sh`):
#
#   HKL_VERSION=0.4.0      install this release instead of the newest
#   HKL_INSTALL=<dir>      install into <dir>/bin instead of ~/.hkl/bin
#   HKL_NO_MODIFY_PATH=1   leave the shell profiles alone
#   HKL_UNINSTALL=1        remove hklc, hkl-lsp and the lines this script added (the
#                          lines stay with HKL_NO_MODIFY_PATH=1)
#
# The source: https://github.com/Hyper-Kepler-Language/Hyper-Kepler-Language.github.io

set -eu

REPO=https://github.com/Hyper-Kepler-Language/hkl
SITE=https://hyper-kepler-language.github.io
MARK='# added by the hkl installer'

say() {
    printf '%s\n' "$*"
}

die() {
    printf 'hkl install: error: %s\n' "$*" >&2
    exit 1
}

need() {
    command -v "$1" >/dev/null 2>&1 || die "this script needs '$1', which is not installed"
}

# The temporary directory and the new programs staged beside the installed ones,
# removed on every way out of the script.
tmp=
staging=
cleanup() {
    if [ -n "$staging" ]; then rm -f "$staging/.hklc.new.$$" "$staging/.hkl-lsp.new.$$"; fi
    if [ -n "$tmp" ]; then rm -rf "$tmp"; fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

# --- The system --------------------------------------------------------------------

detect_system() {
    case "$(uname -s)" in
        Linux) os=linux ;;
        Darwin) os=macos ;;
        *) die "hkl has no release for $(uname -s); there are archives for Linux, macOS and Windows (use install.ps1 there): $REPO/releases" ;;
    esac
    case "$(uname -m)" in
        x86_64 | amd64) arch=x64 ;;
        aarch64 | arm64) arch=arm64 ;;
        *) die "hkl has no release for the processor $(uname -m); there are archives for x64 and arm64" ;;
    esac
    # A shell started under Rosetta on an Apple processor says x86_64: the arm64
    # programs are the right ones there.
    if [ "$os" = macos ] && [ "$arch" = x64 ] &&
        [ "$(sysctl -n sysctl.proc_translated 2>/dev/null || true)" = 1 ]; then
        arch=arm64
    fi
    system="$os-$arch"
}

# --- Downloads ---------------------------------------------------------------------

pick_downloader() {
    if command -v curl >/dev/null 2>&1; then
        downloader=curl
    elif command -v wget >/dev/null 2>&1; then
        downloader=wget
    else
        die "this script needs curl or wget to download hkl"
    fi
}

# download <url> <file>
download() {
    if [ "$downloader" = curl ]; then
        curl --proto '=https' --tlsv1.2 -fsSL --retry 3 -o "$2" "$1"
    else
        wget -q -O "$2" "$1"
    fi
}

# The tag that a link redirects to, or nothing. /releases/latest redirects to
# /releases/tag/<tag>, without GitHub's API and its rate limit.
redirect_target() {
    if [ "$downloader" = curl ]; then
        curl --proto '=https' --tlsv1.2 -fsS -o /dev/null -w '%{redirect_url}' "$1" 2>/dev/null || true
    else
        wget -S --max-redirect=0 -O /dev/null "$1" 2>&1 | tr -d '\r' |
            sed -n 's/^ *[Ll]ocation: *\([^ ]*\).*/\1/p' | head -n 1 || true
    fi
}

# Sets `tag` (such as v0.4.1, or empty if the newest could not be named) and `base`,
# the link that the files of that release are under.
pick_release() {
    version="${HKL_VERSION:-}"
    if [ -n "$version" ]; then
        case "$version" in
            v*) tag="$version" ;;
            *) tag="v$version" ;;
        esac
        case "$tag" in
            *[!A-Za-z0-9.+-]*) die "HKL_VERSION is not a version: $version" ;;
        esac
        base="$REPO/releases/download/$tag"
        return
    fi
    target="$(redirect_target "$REPO/releases/latest")"
    tag="${target##*/}"
    case "$tag" in
        v[0-9]*)
            # Every file comes from the same release, even if a new one is made
            # while this runs.
            base="$REPO/releases/download/$tag"
            ;;
        *)
            tag=
            base="$REPO/releases/latest/download"
            ;;
    esac
}

# --- The checksum ------------------------------------------------------------------

sha256_of() {
    if command -v sha256sum >/dev/null 2>&1; then
        sha256sum "$1" | awk '{ print $1 }'
    elif command -v shasum >/dev/null 2>&1; then
        shasum -a 256 "$1" | awk '{ print $1 }'
    else
        die "this script needs sha256sum or shasum to check the download"
    fi
}

# verify <file> <name in SHA256SUMS> <SHA256SUMS>
verify() {
    expected="$(awk -v name="$2" '$2 == name || $2 == "*" name { print $1; exit }' "$3")"
    [ -n "$expected" ] || die "SHA256SUMS of the release has no line for $2"
    actual="$(sha256_of "$1")"
    if [ "$actual" != "$expected" ]; then
        die "the checksum of $2 is wrong, so nothing was installed:
    expected $expected
    got      $actual"
    fi
}

# --- PATH --------------------------------------------------------------------------

# The bin directory as the profiles write it: $HOME/... where it is under $HOME, so
# the line goes on working if the home directory moves.
profile_dir() {
    case "$bin" in
        "$HOME"/*) printf '%s' "\$HOME/${bin#"$HOME"/}" ;;
        *) printf '%s' "$bin" ;;
    esac
}

# A file ends with a newline before a line is added to it. ($(...) drops a newline
# at the end, so the last character is only left if it is something else.)
end_line() {
    if [ -s "$1" ] && [ -n "$(tail -c 1 "$1")" ]; then
        printf '\n' >>"$1"
    fi
}

# Removes the lines that this script added to a file, keeping the file itself (its
# owner, its permissions and where a link points).
unmark() {
    if [ -f "$1" ] && grep -qF "$MARK" "$1"; then
        grep -vF "$MARK" "$1" >"$tmp/profile" || true
        cat "$tmp/profile" >"$1"
    fi
}

# mark <file> <line>: the file has the line once; an older line of this script (for
# another directory) is replaced.
mark() {
    if [ -f "$1" ] && grep -qxF "$2" "$1"; then
        say "    already in $1"
        return
    fi
    if [ -e "$1" ] && [ ! -w "$1" ]; then
        say "    cannot write $1: add this line to it yourself:"
        say "        $2"
        return
    fi
    unmark "$1"
    end_line "$1"
    printf '%s\n' "$2" >>"$1"
    say "    added to $1"
}

modify_path() {
    case "$bin" in
        *[\"\$\`\\]*)
            say "The directory $bin has a character that a shell profile would read"
            say "differently, so PATH was left alone. Add it to PATH yourself."
            return
            ;;
    esac
    dir="$(profile_dir)"
    line="case \":\$PATH:\" in *\":$dir:\"*) ;; *) export PATH=\"$dir:\$PATH\" ;; esac $MARK"

    say "PATH, for new shells: the line"
    say "    $line"
    mark "$HOME/.profile" "$line"
    for rc in "$HOME/.bashrc" "$HOME/.bash_profile" "$HOME/.zshrc"; do
        if [ -f "$rc" ]; then mark "$rc" "$line"; fi
    done
    # zsh reads none of the above; it is the shell of macOS.
    shell_name="$(basename "${SHELL:-sh}")"
    if [ "$shell_name" = zsh ] && [ ! -f "$HOME/.zshrc" ]; then
        mark "$HOME/.zshrc" "$line"
    fi

    fish_conf="${XDG_CONFIG_HOME:-$HOME/.config}/fish"
    if [ "$shell_name" = fish ] || [ -d "$fish_conf" ]; then
        mkdir -p "$fish_conf/conf.d"
        say "and for fish"
        mark "$fish_conf/conf.d/hkl.fish" "contains -- \"$dir\" \$PATH; or set -gx PATH \"$dir\" \$PATH $MARK"
    fi
}

# What to type so that the shell that ran this finds hklc already.
current_shell_hint() {
    case ":${PATH}:" in
        *":$bin:"*) return ;;
    esac
    say ""
    say "To use hkl in this shell, run:"
    if [ "$(basename "${SHELL:-sh}")" = fish ]; then
        say "    set -gx PATH \"$bin\" \$PATH"
    else
        say "    export PATH=\"$bin:\$PATH\""
    fi
    if [ "${HKL_NO_MODIFY_PATH:-}" != 1 ]; then
        say "New shells find it by themselves."
    fi
}

# --- clang -------------------------------------------------------------------------

check_clang() {
    if [ -n "${HKL_CC:-}" ]; then
        say "hklc builds programs with HKL_CC: $HKL_CC"
        return
    fi
    if command -v clang >/dev/null 2>&1; then
        say "hklc builds programs with $(command -v clang)."
        return
    fi
    say ""
    say "clang is not installed. hklc needs it to build and run programs (hklc check"
    say "works without it). To install it:"
    if [ "$os" = macos ]; then
        say "    xcode-select --install"
    elif command -v apt-get >/dev/null 2>&1; then
        say "    sudo apt-get install clang"
    elif command -v dnf >/dev/null 2>&1; then
        say "    sudo dnf install clang"
    elif command -v pacman >/dev/null 2>&1; then
        say "    sudo pacman -S clang"
    elif command -v zypper >/dev/null 2>&1; then
        say "    sudo zypper install clang"
    elif command -v apk >/dev/null 2>&1; then
        say "    sudo apk add clang"
    else
        say "    the package 'clang' of your system, or https://releases.llvm.org/"
    fi
}

# --- Install and uninstall ---------------------------------------------------------

pick_directory() {
    if [ -n "${HKL_INSTALL:-}" ]; then
        root="$HKL_INSTALL"
    else
        [ -n "${HOME:-}" ] || die "HOME is not set; set HKL_INSTALL to the directory to install into"
        root="$HOME/.hkl"
    fi
    bin="$root/bin"
}

install_hkl() {
    need uname
    need tar
    need awk
    need mktemp
    detect_system
    pick_downloader
    pick_release
    pick_directory

    asset="hkl-$system.tar.gz"
    if [ -n "$tag" ]; then
        say "Installing hkl $tag for $system into $bin"
    else
        say "Installing the newest hkl for $system into $bin"
    fi

    tmp="$(mktemp -d "${TMPDIR:-/tmp}/hkl-install.XXXXXX")"
    download "$base/SHA256SUMS" "$tmp/SHA256SUMS" ||
        die "could not download $base/SHA256SUMS${HKL_VERSION:+ (is $HKL_VERSION a release of hkl? See $REPO/releases)}"
    download "$base/$asset" "$tmp/$asset" ||
        die "could not download $base/$asset"
    verify "$tmp/$asset" "$asset" "$tmp/SHA256SUMS"

    tar -xzf "$tmp/$asset" -C "$tmp"
    for program in hklc hkl-lsp; do
        [ -f "$tmp/hkl-$system/$program" ] || die "the archive $asset has no hkl-$system/$program"
    done

    mkdir -p "$bin"
    bin="$(cd "$bin" && pwd)"
    # Each program is copied beside the old one first and then renamed over it, so
    # neither is ever half written, and a program that is running goes on running.
    staging="$bin"
    for program in hklc hkl-lsp; do
        cp "$tmp/hkl-$system/$program" "$bin/.$program.new.$$"
        chmod 755 "$bin/.$program.new.$$"
    done
    for program in hklc hkl-lsp; do
        mv -f "$bin/.$program.new.$$" "$bin/$program"
    done
    staging=

    # hklc without arguments prints its usage (and ends with 2). 126 and above mean
    # that it could not start, or was killed.
    status=0
    "$bin/hklc" >/dev/null 2>&1 || status=$?
    if [ "$status" -ge 126 ]; then
        say "warning: $bin/hklc was installed but does not start on this machine (status $status)"
    fi

    say ""
    say "Installed hkl ${tag:-(the newest release)}:"
    say "    $bin/hklc      the compiler"
    say "    $bin/hkl-lsp   the language server"
    say ""

    if [ "${HKL_NO_MODIFY_PATH:-}" = 1 ]; then
        say "PATH was left alone (HKL_NO_MODIFY_PATH=1)."
    else
        modify_path
    fi
    current_shell_hint
    check_clang

    say ""
    say "Next: write hello.hkl and run it with"
    say "    hklc run hello.hkl"
    say "Learn hkl at $SITE/learn/install/"
}

uninstall_hkl() {
    pick_directory
    tmp="$(mktemp -d "${TMPDIR:-/tmp}/hkl-install.XXXXXX")"
    rm -f "$bin/hklc" "$bin/hkl-lsp"
    rmdir "$bin" 2>/dev/null || true
    rmdir "$root" 2>/dev/null || true
    say "Removed hklc and hkl-lsp from $bin"
    if [ "${HKL_NO_MODIFY_PATH:-}" = 1 ]; then
        say "The shell profiles were left alone (HKL_NO_MODIFY_PATH=1)."
    elif [ -n "${HOME:-}" ]; then
        for f in "$HOME/.profile" "$HOME/.bashrc" "$HOME/.bash_profile" "$HOME/.zshrc"; do
            if [ -f "$f" ] && grep -qF "$MARK" "$f"; then
                unmark "$f"
                say "Removed the PATH line from $f"
            fi
        done
        fish_file="${XDG_CONFIG_HOME:-$HOME/.config}/fish/conf.d/hkl.fish"
        if [ -f "$fish_file" ]; then
            rm -f "$fish_file"
            say "Removed $fish_file"
        fi
    fi
}

if [ "${HKL_UNINSTALL:-}" = 1 ]; then
    uninstall_hkl
else
    install_hkl
fi
