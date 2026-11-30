package main

import (
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
)

func TestQuizManageState(t *testing.T) {
	cases := []struct {
		v    quizManageVideo
		want string
	}{
		{quizManageVideo{}, "Test yo'q"},
		{quizManageVideo{QuizID: 1}, "Savolsiz"},
		{quizManageVideo{QuizID: 1, QuestionCount: 3}, "Qoralama"},
		{quizManageVideo{QuizID: 1, QuestionCount: 3, Published: true}, "Nashrda"},
	}
	for _, tc := range cases {
		if got := quizManageState(tc.v); got != tc.want {
			t.Errorf("got %q want %q", got, tc.want)
		}
	}
}

func TestQuizQuestionFields(t *testing.T) {
	form := url.Values{"body": {"2+2=?"}, "a": {"1"}, "b": {"2"}, "c": {"4"}, "d": {"8"}, "correct": {"c"}}
	req := httptest.NewRequest("POST", "/admin/quizzes/question/edit", strings.NewReader(form.Encode()))
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	if err := req.ParseForm(); err != nil {
		t.Fatal(err)
	}
	q, ok := quizQuestionFields(req)
	if !ok || q.Correct != "C" {
		t.Fatalf("valid question rejected: %+v, %v", q, ok)
	}
	form.Set("correct", "X")
	req = httptest.NewRequest("POST", "/admin/quizzes/question/edit", strings.NewReader(form.Encode()))
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	_ = req.ParseForm()
	if _, ok := quizQuestionFields(req); ok {
		t.Fatal("invalid answer accepted")
	}
}