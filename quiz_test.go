package main

import "testing"

func TestScoreQuiz(t *testing.T) {
	keys := []quizKey{{1, "A"}, {2, "C"}, {3, "D"}}
	score, err := scoreQuiz(keys, map[int]string{1: "A", 2: "B", 3: "D"})
	if err != nil || score != 2 {
		t.Fatalf("want 2, got %d, %v", score, err)
	}
}

func TestScoreQuizRequiresEveryAnswer(t *testing.T) {
	keys := []quizKey{{1, "A"}, {2, "B"}}
	if _, err := scoreQuiz(keys, map[int]string{1: "A"}); err == nil {
		t.Fatal("missing answer must be rejected")
	}
}
