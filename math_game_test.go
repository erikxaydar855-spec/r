package main

import (
	"strconv"
	"strings"
	"testing"
)

func TestMathGameProblemAndChoices(t *testing.T) {
	for grade := 1; grade <= 7; grade++ {
		for number := 0; number < 50; number++ {
			body, answer := mathGameProblem(grade, number)
			if body == "" || !strings.Contains(body, "?") {
				t.Fatalf("grade %d: bad problem %q", grade, body)
			}
			options, correct := mathGameChoices(answer)
			found := 0
			unique := map[string]bool{}
			for i, choice := range options {
				if unique[choice] {
					t.Fatalf("duplicate grade %d: %v", grade, options)
				}
				unique[choice] = true
				if choice == strconv.Itoa(answer) {
					found++
					if correct != string(rune('A'+i)) {
						t.Fatalf("incorrect answer key grade %d", grade)
					}
				}
			}
			if found != 1 {
				t.Fatalf("answer count grade %d: %d", grade, found)
			}
		}
	}
}

func TestMathGameGrades(t *testing.T) {
	for i := 0; i < 20; i++ {
		body, answer := mathGameProblem(1, i)
		if answer < 2 || answer > 20 || !strings.Contains(body, "+") {
			t.Fatalf("grade 1: %s = %d", body, answer)
		}
		body, answer = mathGameProblem(6, i)
		if i%2 == 0 && answer >= 0 {
			t.Fatalf("grade 6 negative multiplication: %q %d", body, answer)
		}
	}
}
