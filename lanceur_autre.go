//go:build !windows

package main

import (
	"fmt"
	"os"
	"os/exec"
)

func dire(t string)       { fmt.Fprintln(os.Stderr, t) }
func arreter(c *exec.Cmd) { c.Process.Signal(os.Interrupt) }
