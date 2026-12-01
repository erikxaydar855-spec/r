package main

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"io"
	"testing"
)

func TestEduGameBank9000(t *testing.T) {
	zr, err := gzip.NewReader(bytes.NewReader(eduGameSeeds))
	if err != nil {
		t.Fatal(err)
	}
	defer zr.Close()
	raw, err := io.ReadAll(zr)
	if err != nil {
		t.Fatal(err)
	}
	var items []eduGameSeed
	if err = json.Unmarshal(raw, &items); err != nil {
		t.Fatal(err)
	}
	if len(items) != 9000 {
		t.Fatalf("question count: %d != 9000", len(items))
	}
	count := map[string]int{}
	seen := map[string]bool{}
	distinct := map[string]map[string]bool{}
	for _, q := range items {
		if !eduGameValidMode(q.Mode) || !eduGameValidSubject(q.Subject) || q.Grade < 1 || q.Grade > 7 || len(q.UID) != 64 || q.Body == "" || q.Concept == "" {
			t.Fatalf("invalid question: %+v", q)
		}
		if seen[q.UID] {
			t.Fatalf("duplicate bank ID: %s", q.UID)
		}
		seen[q.UID] = true
		options := []string{q.A, q.B, q.C, q.D}
		unique := map[string]bool{}
		for _, o := range options {
			if o == "" || unique[o] {
				t.Fatalf("invalid options: %+v", q)
			}
			unique[o] = true
		}
		if len(q.Correct) != 1 || q.Correct[0] < 'A' || q.Correct[0] > 'D' {
			t.Fatalf("invalid answer key: %+v", q)
		}
		count[q.Mode]++
		group := q.Mode + "|" + q.Subject + "|" + string(rune('0'+q.Grade))
		if distinct[group] == nil {
			distinct[group] = map[string]bool{}
		}
		distinct[group][q.Concept] = true
	}
	for _, mode := range eduGameModes {
		if count[mode.Code] != 3000 {
			t.Fatalf("%s: %d questions", mode.Code, count[mode.Code])
		}
	}
	if len(distinct) != 3*5*7 {
		t.Fatalf("groups: %d != 105", len(distinct))
	}
	for group, concepts := range distinct {
		if len(concepts) < 10 {
			t.Fatalf("%s: only %d concepts", group, len(concepts))
		}
	}
}

func TestEduGameTimers(t *testing.T) {
	if eduGameTimeLimit(eduGameMouse) != 5 {
		t.Fatal("mouse game must allow 5 seconds")
	}
	if eduGameTimeLimit(eduGameRope) != 12 {
		t.Fatal("rope clock invalid")
	}
	if eduGameTimeLimit(eduGameField) != 0 {
		t.Fatal("field mode should be turn-based")
	}
}

func TestEduGameOptions(t *testing.T) {
	for _, n := range []int{10, 15, 20, 25} {
		if !eduGameRoundChoice(n) {
			t.Fatalf("missing valid choice %d", n)
		}
	}
	for _, n := range []int{-1, 0, 5, 9, 11, 30, 100} {
		if eduGameRoundChoice(n) {
			t.Fatalf("unexpected option %d", n)
		}
	}
}
func TestEduGameGenderFromClassProfile(t *testing.T) {
	for raw, expected := range map[string]string{
		"O‘g‘il": "boy", "O'g'il bola": "boy", "Erkak": "boy", "male": "boy", "Qiz": "girl", "Qiz bola": "girl", "Ayol": "girl", "female": "girl", "": "neutral", "Noma’lum": "neutral",
	} {
		if got := eduGameGender(raw); got != expected {
			t.Errorf("gender %q got %s, expected %s", raw, got, expected)
		}
	}
}
