package main

import "testing"

func TestClassQuizTwoDifferentAnswers(t *testing.T) {
	if classQuizMark("A", "D", "A", "D") != 2 {
		t.Fatal("two correct answers")
	}
	if classQuizMark("B", "C", "B", "D") != 1 {
		t.Fatal("one correct answer")
	}
	if classQuizMark("B", "C", "D", "A") != 0 {
		t.Fatal("zero correct answers")
	}
}
func TestClassQuizValidation(t *testing.T) {
	for _, x := range []string{"A", "B", "C", "D"} {
		if !classQuizChoiceValid(x) {
			t.Fatal("valid answer", x)
		}
	}
	for _, x := range []string{"X", "", "a", "AA"} {
		if classQuizChoiceValid(x) {
			t.Fatal("invalid answer", x)
		}
	}
	if _, err := classQuizID("0"); err == nil {
		t.Fatal("zero id must fail")
	}
	if _, err := classQuizID("1"); err != nil {
		t.Fatal(err)
	}
}
