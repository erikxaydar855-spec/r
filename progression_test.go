package main

import "testing"

func TestPhase4Percent(t *testing.T) {
	tests := []struct{ correct, total, want int }{
		{0, 4, 0}, {3, 4, 75}, {1, 3, 33}, {4, 4, 100}, {-1, 4, 0}, {5, 4, 0}, {1, 0, 0},
	}
	for _, tt := range tests {
		got := phase4Percent(tt.correct, tt.total)
		if got != tt.want {
			t.Errorf("percent(%d,%d)=%d want %d", tt.correct, tt.total, got, tt.want)
		}
	}
}
func TestPhase4BadgeThresholds(t *testing.T) {
	none := phase4Badges(0, 0)
	for _, b := range none {
		if b.Earned {
			t.Errorf("unearned badge %s", b.Name)
		}
	}
	badges := phase4Badges(3, 3)
	if !badges[0].Earned || !badges[1].Earned || !badges[3].Earned || badges[2].Earned || badges[4].Earned {
		t.Fatalf("unexpected badges at 3 completed 3 excellent: %+v", badges)
	}
}
