package main

import "testing"

func TestClassroomQuestionRequirement(t *testing.T) {
	tests := []struct{ students, want int }{{-1, 0}, {0, 0}, {1, 2}, {2, 4}, {25, 50}, {125, 250}}
	for _, tt := range tests {
		if got := classQuizQuestionRequirement(tt.students); got != tt.want {
			t.Fatalf("students=%d got=%d want=%d", tt.students, got, tt.want)
		}
	}
}
func TestClassroomTimeValidation(t *testing.T) {
	for _, n := range []int{15, 30, 60, 180, 300} {
		if !classQuizTimeValid(n) {
			t.Fatal(n)
		}
	}
	for _, n := range []int{-1, 0, 14, 301, 600} {
		if classQuizTimeValid(n) {
			t.Fatal(n)
		}
	}
}

func TestPhase4TemplateParsing(t *testing.T) {
	if _, err := parseTemplates("templates"); err != nil {
		t.Fatal("template parsing failed:", err)
	}
}
