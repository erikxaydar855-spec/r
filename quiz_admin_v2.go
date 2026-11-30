package main

import (
	"database/sql"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"unicode/utf8"
)

// Quiz management is staff-only. Existing attempts are deliberately retained
// when questions are edited or a quiz is hidden from students.
type quizManageVideo struct {
	ID, QuizID, QuestionCount, AttemptCount, Seconds int
	Title                                            string
	Published                                        bool
	State                                            string
}

type quizManageAttempt struct {
	Username       string
	Correct, Total int
	Date           string
}

type quizManageStats struct {
	Quizzes, Published, Attempts int
}

func quizManageState(v quizManageVideo) string {
	if v.QuizID == 0 {
		return "Test yo'q"
	}
	if v.QuestionCount == 0 {
		return "Savolsiz"
	}
	if v.Published {
		return "Nashrda"
	}
	return "Qoralama"
}

func (a *App) quizAdminPage(w http.ResponseWriter, r *http.Request) {
	if !a.currentUserIsStaff(r) {
		http.Error(w, "Ruxsat yo'q", http.StatusForbidden)
		return
	}
	search := strings.TrimSpace(r.URL.Query().Get("search"))
	if utf8.RuneCountInString(search) > 100 {
		http.Error(w, "Qidiruv juda uzun", http.StatusBadRequest)
		return
	}
	status := r.URL.Query().Get("status")
	switch status {
	case "", "all":
		status = "all"
	case "published", "draft", "none":
	default:
		status = "all"
	}
	page, _ := strconv.Atoi(r.URL.Query().Get("page"))
	if page < 1 {
		page = 1
	}
	if page > 10000 {
		http.Error(w, "Sahifa mavjud emas", 404)
		return
	}

	where := " WHERE v.status='PB' "
	args := make([]any, 0, 2)
	if search != "" {
		where += " AND POSITION(LOWER(?) IN LOWER(v.title)) > 0 "
		args = append(args, search)
	}
	switch status {
	case "published":
		where += ` AND q.is_published=TRUE AND EXISTS (SELECT 1 FROM itube_quiz_questions x WHERE x.quiz_id=q.id AND x.review_status='approved') `
	case "draft":
		where += ` AND q.id IS NOT NULL AND (q.is_published=FALSE OR NOT EXISTS (SELECT 1 FROM itube_quiz_questions x WHERE x.quiz_id=q.id AND x.review_status='approved')) `
	case "none":
		where += ` AND q.id IS NULL `
	}
	from := " FROM news_app_new_video v LEFT JOIN itube_quizzes q ON q.video_id=v.id "
	var total int
	if err := a.db.QueryRow("SELECT COUNT(*)"+from+where, args...).Scan(&total); err != nil {
		http.Error(w, "Testlar ro'yxatini o'qib bo'lmadi", 500)
		return
	}
	const pageSize = 30
	offset := (page - 1) * pageSize
	listArgs := append(append([]any{}, args...), pageSize, offset)
	rows, err := a.db.Query(`SELECT v.id, v.title, COALESCE(q.id,0), COALESCE(q.is_published,FALSE),
        (SELECT COUNT(*) FROM itube_quiz_questions x WHERE x.quiz_id=q.id AND x.review_status='approved'),
        (SELECT COUNT(*) FROM itube_quiz_attempts a WHERE a.quiz_id=q.id)`+
		from+where+` ORDER BY v.created_time DESC, v.id DESC LIMIT ? OFFSET ?`, listArgs...)
	if err != nil {
		http.Error(w, "Testlar ro'yxatini o'qib bo'lmadi", 500)
		return
	}
	videos := make([]quizManageVideo, 0)
	for rows.Next() {
		var v quizManageVideo
		if err := rows.Scan(&v.ID, &v.Title, &v.QuizID, &v.Published, &v.QuestionCount, &v.AttemptCount); err != nil {
			rows.Close()
			http.Error(w, "Database xatosi", 500)
			return
		}
		v.State = quizManageState(v)
		videos = append(videos, v)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		http.Error(w, "Database xatosi", 500)
		return
	}

	var stats quizManageStats
	if err := a.db.QueryRow(`SELECT COUNT(*), COUNT(*) FILTER(WHERE is_published=TRUE) FROM itube_quizzes`).Scan(&stats.Quizzes, &stats.Published); err != nil {
		http.Error(w, "Database xatosi", 500)
		return
	}
	if err := a.db.QueryRow(`SELECT COUNT(*) FROM itube_quiz_attempts`).Scan(&stats.Attempts); err != nil {
		http.Error(w, "Database xatosi", 500)
		return
	}

	var selected quizManageVideo
	questions := make([]quizQuestion, 0)
	attempts := make([]quizManageAttempt, 0)
	var attemptTotal int
	var avg float64
	videoID, _ := strconv.Atoi(r.URL.Query().Get("video_id"))
	if videoID > 0 {
		err := a.db.QueryRow(`SELECT v.id,v.title,COALESCE(q.id,0),COALESCE(q.is_published,FALSE),COALESCE(q.seconds_per_student,60),
            (SELECT COUNT(*) FROM itube_quiz_questions x WHERE x.quiz_id=q.id AND x.review_status='approved'),
            (SELECT COUNT(*) FROM itube_quiz_attempts a WHERE a.quiz_id=q.id)
            FROM news_app_new_video v LEFT JOIN itube_quizzes q ON q.video_id=v.id
            WHERE v.id=? AND v.status='PB'`, videoID).
			Scan(&selected.ID, &selected.Title, &selected.QuizID, &selected.Published, &selected.Seconds, &selected.QuestionCount, &selected.AttemptCount)
		if err == sql.ErrNoRows {
			http.NotFound(w, r)
			return
		}
		if err != nil {
			http.Error(w, "Database xatosi", 500)
			return
		}
		selected.State = quizManageState(selected)
		if selected.QuizID > 0 {
			qrows, err := a.db.Query(`SELECT id,body,choice_a,choice_b,choice_c,choice_d,correct_choice
                FROM itube_quiz_questions WHERE quiz_id=? ORDER BY id`, selected.QuizID)
			if err != nil {
				http.Error(w, "Database xatosi", 500)
				return
			}
			for qrows.Next() {
				var q quizQuestion
				if err := qrows.Scan(&q.ID, &q.Body, &q.A, &q.B, &q.C, &q.D, &q.Correct); err != nil {
					qrows.Close()
					http.Error(w, "Database xatosi", 500)
					return
				}
				questions = append(questions, q)
			}
			err = qrows.Err()
			qrows.Close()
			if err != nil {
				http.Error(w, "Database xatosi", 500)
				return
			}
			if err := a.db.QueryRow(`SELECT COUNT(*), COALESCE(AVG(correct_count*100.0/NULLIF(total_count,0)),0)
                FROM itube_quiz_attempts WHERE quiz_id=?`, selected.QuizID).Scan(&attemptTotal, &avg); err != nil {
				http.Error(w, "Database xatosi", 500)
				return
			}
			arows, err := a.db.Query(`SELECT u.username,a.correct_count,a.total_count,
                TO_CHAR(a.attempted_at,'YYYY-MM-DD HH24:MI')
                FROM itube_quiz_attempts a JOIN auth_user u ON u.id=a.user_id
                WHERE a.quiz_id=? ORDER BY a.attempted_at DESC, a.id DESC LIMIT 12`, selected.QuizID)
			if err != nil {
				http.Error(w, "Database xatosi", 500)
				return
			}
			for arows.Next() {
				var attempt quizManageAttempt
				if err := arows.Scan(&attempt.Username, &attempt.Correct, &attempt.Total, &attempt.Date); err != nil {
					arows.Close()
					http.Error(w, "Database xatosi", 500)
					return
				}
				attempts = append(attempts, attempt)
			}
			err = arows.Err()
			arows.Close()
			if err != nil {
				http.Error(w, "Database xatosi", 500)
				return
			}
		}
	}
	notice := ""
	switch r.URL.Query().Get("notice") {
	case "created":
		notice = "Savol saqlandi. Testni nashr qilishni unutmang."
	case "edited":
		notice = "Savol yangilandi."
	case "deleted":
		notice = "Savol o'chirildi."
	case "published":
		notice = "Test o'quvchilarga ochildi."
	case "draft":
		notice = "Test qoralamaga o'tkazildi."
	}
	query := "search=" + url.QueryEscape(search) + "&status=" + url.QueryEscape(status)
	a.render(w, r, "quiz_admin.html", map[string]any{
		"Videos": videos, "Selected": selected, "Questions": questions,
		"Attempts": attempts, "AttemptTotal": attemptTotal, "Average": fmt.Sprintf("%.1f", avg),
		"Stats": stats, "Search": search, "Status": status, "Page": page,
		"Total": total, "HasPrev": page > 1, "HasNext": offset+len(videos) < total,
		"PrevURL": "/admin/quizzes?" + query + "&page=" + strconv.Itoa(page-1),
		"NextURL": "/admin/quizzes?" + query + "&page=" + strconv.Itoa(page+1),
		"Notice":  notice,
	})
}

func quizQuestionFields(r *http.Request) (quizQuestion, bool) {
	q := quizQuestion{
		Body:    strings.TrimSpace(r.FormValue("body")),
		A:       strings.TrimSpace(r.FormValue("a")),
		B:       strings.TrimSpace(r.FormValue("b")),
		C:       strings.TrimSpace(r.FormValue("c")),
		D:       strings.TrimSpace(r.FormValue("d")),
		Correct: strings.ToUpper(strings.TrimSpace(r.FormValue("correct"))),
	}
	if q.Body == "" || q.A == "" || q.B == "" || q.C == "" || q.D == "" {
		return q, false
	}
	if utf8.RuneCountInString(q.Body) > 1000 || utf8.RuneCountInString(q.A) > 300 ||
		utf8.RuneCountInString(q.B) > 300 || utf8.RuneCountInString(q.C) > 300 ||
		utf8.RuneCountInString(q.D) > 300 {
		return q, false
	}
	switch q.Correct {
	case "A", "B", "C", "D":
		return q, true
	}
	return q, false
}

func (a *App) quizAdminEditQuestion(w http.ResponseWriter, r *http.Request) {
	if !a.currentUserIsStaff(r) {
		http.Error(w, "Ruxsat yo'q", 403)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 32<<10)
	if err := r.ParseForm(); err != nil || !a.verifyCSRFToken(r) {
		http.Error(w, "Form yoki CSRF xatosi", 400)
		return
	}
	videoID, e1 := strconv.Atoi(r.FormValue("video_id"))
	questionID, e2 := strconv.Atoi(r.FormValue("question_id"))
	if e1 != nil || e2 != nil || videoID < 1 || questionID < 1 {
		http.Error(w, "ID noto'g'ri", 400)
		return
	}
	q, valid := quizQuestionFields(r)
	if !valid {
		http.Error(w, "Savol va 4 javobni to'g'ri kiriting", 400)
		return
	}
	res, err := a.db.Exec(`UPDATE itube_quiz_questions SET body=?,choice_a=?,choice_b=?,choice_c=?,
        choice_d=?,correct_choice=? WHERE id=? AND quiz_id IN
        (SELECT id FROM itube_quizzes WHERE video_id=?)`,
		q.Body, q.A, q.B, q.C, q.D, q.Correct, questionID, videoID)
	if err != nil {
		http.Error(w, "Tahrirlashda xatolik", 500)
		return
	}
	count, err := res.RowsAffected()
	if err != nil || count != 1 {
		http.NotFound(w, r)
		return
	}
	http.Redirect(w, r, "/admin/quizzes?video_id="+strconv.Itoa(videoID)+"&notice=edited", http.StatusSeeOther)
}

func (a *App) quizAdminSetPublished(w http.ResponseWriter, r *http.Request) {
	if !a.currentUserIsStaff(r) {
		http.Error(w, "Ruxsat yo'q", 403)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	if err := r.ParseForm(); err != nil || !a.verifyCSRFToken(r) {
		http.Error(w, "Form yoki CSRF xatosi", 400)
		return
	}
	videoID, err := strconv.Atoi(r.FormValue("video_id"))
	if err != nil || videoID < 1 {
		http.Error(w, "Video noto'g'ri", 400)
		return
	}
	action := r.FormValue("action")
	var query string
	switch action {
	case "publish":
		query = `UPDATE itube_quizzes q SET is_published=TRUE WHERE q.video_id=?
            AND EXISTS (SELECT 1 FROM itube_quiz_questions x WHERE x.quiz_id=q.id AND x.review_status='approved')
            AND EXISTS (SELECT 1 FROM news_app_new_video v WHERE v.id=q.video_id AND v.status='PB')`
	case "draft":
		query = `UPDATE itube_quizzes SET is_published=FALSE WHERE video_id=?`
	default:
		http.Error(w, "Noto'g'ri amal", 400)
		return
	}
	res, err := a.db.Exec(query, videoID)
	if err != nil {
		http.Error(w, "Statusni o'zgartirib bo'lmadi", 500)
		return
	}
	count, err := res.RowsAffected()
	if err != nil || count != 1 {
		http.Error(w, "Test topilmadi yoki savollar mavjud emas", 400)
		return
	}
	http.Redirect(w, r, "/admin/quizzes?video_id="+strconv.Itoa(videoID)+"&notice="+action, http.StatusSeeOther)
}
