package main

import (
	"net/http"
)

// Phase 4: scores are derived from saved quiz attempts. Repeating the same
// quiz only improves its best result; attempts cannot endlessly farm points.
type phase4Badge struct {
	Name, Detail string
	Earned       bool
}

type phase4Attempt struct {
	Title, Date             string
	Correct, Total, Percent int
}

type phase4Rank struct {
	Place, Points, Completed int
	Name                     string
	IsMe                     bool
}

func phase4Percent(correct, total int) int {
	if total <= 0 || correct < 0 || correct > total {
		return 0
	}
	return correct * 100 / total
}

func phase4Badges(completed, excellent int) []phase4Badge {
	return []phase4Badge{
		{Name: "Ilk qadam", Detail: "Birinchi testni yakunlash", Earned: completed >= 1},
		{Name: "Izlanuvchi", Detail: "3 xil testni ishlash", Earned: completed >= 3},
		{Name: "Bilimdon", Detail: "5 xil testni ishlash", Earned: completed >= 5},
		{Name: "A'lochi", Detail: "3 xil testdan kamida 90% olish", Earned: excellent >= 3},
		{Name: "Faol o'quvchi", Detail: "10 xil testni ishlash", Earned: completed >= 10},
	}
}

func (a *App) phase4ProgressPage(w http.ResponseWriter, r *http.Request) {
	userID, ok := a.currentUserID(r)
	if !ok {
		http.Redirect(w, r, "/auth", http.StatusSeeOther)
		return
	}
	if a.currentUserRole(r) != "user" || a.currentUserIsStaff(r) {
		http.Error(w, "Bu sahifa faqat shaxsiy foydalanuvchilar uchun", http.StatusForbidden)
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")

	// Count only currently published quizzes. Old attempts are not deleted
	// when a quiz is unpublished; they simply stop counting toward the ranking.
	var points, completed, excellent int
	err := a.db.QueryRow(`WITH best AS (
        SELECT at.quiz_id, MAX(at.correct_count * 100 / at.total_count) AS pct
        FROM itube_quiz_attempts at
        JOIN itube_quizzes q ON q.id=at.quiz_id
        JOIN news_app_new_video v ON v.id=q.video_id
        WHERE at.user_id=? AND at.total_count>0 AND q.is_published=TRUE AND v.status='PB'
        GROUP BY at.quiz_id
    ) SELECT COALESCE(SUM(pct),0), COUNT(*), COUNT(*) FILTER (WHERE pct>=90) FROM best`, userID).
		Scan(&points, &completed, &excellent)
	if err != nil {
		http.Error(w, "Natijalarni o'qishda xatolik", http.StatusInternalServerError)
		return
	}

	rows, err := a.db.Query(`SELECT COALESCE(v.title, 'Videodars'), at.correct_count,
        at.total_count, TO_CHAR(at.attempted_at, 'YYYY-MM-DD HH24:MI')
        FROM itube_quiz_attempts at
        JOIN itube_quizzes q ON q.id=at.quiz_id
        JOIN news_app_new_video v ON v.id=q.video_id
        WHERE at.user_id=?
        ORDER BY at.attempted_at DESC, at.id DESC LIMIT 12`, userID)
	if err != nil {
		http.Error(w, "Natijalarni o'qishda xatolik", http.StatusInternalServerError)
		return
	}
	history := make([]phase4Attempt, 0)
	for rows.Next() {
		var h phase4Attempt
		if err := rows.Scan(&h.Title, &h.Correct, &h.Total, &h.Date); err != nil {
			rows.Close()
			http.Error(w, "Natijalarni o'qishda xatolik", http.StatusInternalServerError)
			return
		}
		h.Percent = phase4Percent(h.Correct, h.Total)
		history = append(history, h)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		http.Error(w, "Natijalarni o'qishda xatolik", http.StatusInternalServerError)
		return
	}

	a.render(w, r, "progression.html", map[string]any{
		"Points": points, "Completed": completed, "Excellent": excellent,
		"Badges": phase4Badges(completed, excellent), "History": history,
	})
}

func (a *App) phase4RankingPage(w http.ResponseWriter, r *http.Request) {
	userID, ok := a.currentUserID(r)
	if !ok {
		http.Redirect(w, r, "/auth", http.StatusSeeOther)
		return
	}
	if a.currentUserRole(r) != "user" || a.currentUserIsStaff(r) {
		http.Error(w, "Bu sahifa faqat shaxsiy foydalanuvchilar uchun", http.StatusForbidden)
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")

	// Every active individual user appears, including those with 0 points.
	// Only profile usernames are public; never expose email, school or contacts.
	// Classroom results are stored separately and do not affect this ranking.
	rows, err := a.db.Query(`WITH best AS (
        SELECT at.user_id, at.quiz_id,
               MAX(at.correct_count * 100 / at.total_count) AS pct
        FROM itube_quiz_attempts at
        JOIN itube_quizzes q ON q.id=at.quiz_id
        JOIN news_app_new_video v ON v.id=q.video_id
        WHERE at.total_count>0 AND q.is_published=TRUE AND v.status='PB'
        GROUP BY at.user_id, at.quiz_id
    ), totals AS (
        SELECT user_id, COALESCE(SUM(pct),0)::integer AS points,
               COUNT(*)::integer AS completed FROM best GROUP BY user_id
    ), ranked AS (
        SELECT u.id AS user_id, COALESCE(NULLIF(TRIM(u.username),''),'Foydalanuvchi') AS display_name,
            COALESCE(t.points,0) AS points, COALESCE(t.completed,0) AS completed,
            RANK() OVER (ORDER BY COALESCE(t.points,0) DESC, COALESCE(t.completed,0) DESC) AS place
        FROM auth_user u LEFT JOIN totals t ON t.user_id=u.id
        WHERE u.role='user' AND COALESCE(u.is_staff,0)=0 AND COALESCE(u.is_active,1)=1
    ) SELECT place, display_name, points, completed, user_id
      FROM ranked ORDER BY place, user_id`)
	if err != nil {
		http.Error(w, "Reytingni o'qishda xatolik", 500)
		return
	}
	ranks := make([]phase4Rank, 0)
	myRank, myPoints := 0, 0
	for rows.Next() {
		var x phase4Rank
		var id int
		if err := rows.Scan(&x.Place, &x.Name, &x.Points, &x.Completed, &id); err != nil {
			rows.Close()
			http.Error(w, "Reytingni o'qishda xatolik", 500)
			return
		}
		x.IsMe = id == userID
		if x.IsMe {
			myRank, myPoints = x.Place, x.Points
		}
		ranks = append(ranks, x)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		http.Error(w, "Reytingni o'qishda xatolik", 500)
		return
	}
	a.render(w, r, "ranking.html", map[string]any{"Ranks": ranks, "MyRank": myRank, "MyPoints": myPoints, "UserCount": len(ranks)})
}
