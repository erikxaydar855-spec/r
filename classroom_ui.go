package main

import (
	"database/sql"
	"errors"
	"net/http"
	"strconv"
	"strings"
)

// Class users get a read-only overview of admin-published video quizzes.
// School/staff users keep their existing management tools.
type classLessonVideo struct {
	ID, QuizID, Questions, Required, Seconds int
	Title, Slug                              string
	Ready                                    bool
}

type classLessonHistory struct {
	ID, Done, Total                         int
	VideoTitle, VideoSlug, State, CreatedAt string
}

func classQuizTimeValid(seconds int) bool { return seconds >= 15 && seconds <= 300 }
func classQuizQuestionRequirement(students int) int {
	if students <= 0 {
		return 0
	}
	return 2 * students
}

func (a *App) classQuizSessionID(r *http.Request) (int, bool) {
	if a.currentUserRole(r) != "class" {
		return 0, false
	}
	session, err := a.store.Get(r, "itube_session")
	if err != nil {
		return 0, false
	}
	classID, ok := session.Values["class_id"].(int)
	return classID, ok && classID > 0 && a.classQuizCanAccess(r, classID)
}

func (a *App) classQuizLanding(w http.ResponseWriter, r *http.Request) {
	if a.currentUserRole(r) == "class" {
		a.classQuizClassroomDashboard(w, r)
		return
	}
	a.classQuizManage(w, r)
}

func (a *App) classQuizClassroomDashboard(w http.ResponseWriter, r *http.Request) {
	classID, ok := a.classQuizSessionID(r)
	if !ok {
		http.Error(w, "Sinf hisobiga kiring", http.StatusForbidden)
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	var className string
	var students int
	err := a.db.QueryRow(`SELECT class_name, (SELECT COUNT(*) FROM students WHERE class_id=c.id)
        FROM class_profile c WHERE c.id=?`, classID).Scan(&className, &students)
	if err != nil {
		http.Error(w, "Sinf ma'lumoti topilmadi", 500)
		return
	}

	rows, err := a.db.Query(`SELECT v.id, v.slug, v.title, q.id, q.seconds_per_student,
        (SELECT COUNT(DISTINCT LOWER(BTRIM(x.body))) FROM itube_quiz_questions x
          WHERE x.quiz_id=q.id AND x.review_status='approved')
        FROM itube_quizzes q JOIN news_app_new_video v ON v.id=q.video_id
        WHERE q.is_published=TRUE AND v.status='PB'
        ORDER BY v.created_time DESC, v.id DESC LIMIT 150`)
	if err != nil {
		http.Error(w, "Videolarni yuklab bo'lmadi", 500)
		return
	}
	videos := make([]classLessonVideo, 0)
	for rows.Next() {
		var x classLessonVideo
		err := rows.Scan(&x.ID, &x.Slug, &x.Title, &x.QuizID, &x.Seconds, &x.Questions)
		if err != nil {
			break
		}
		x.Required = classQuizQuestionRequirement(students)
		x.Ready = x.Required > 0 && x.Questions >= x.Required
		videos = append(videos, x)
	}
	scanErr := rows.Err()
	rows.Close()
	if err != nil || scanErr != nil {
		http.Error(w, "Videolarni o'qib bo'lmadi", 500)
		return
	}

	rows, err = a.db.Query(`SELECT ru.id, v.title, v.slug, ru.state,
        TO_CHAR(ru.created_at AT TIME ZONE 'Asia/Tashkent','DD.MM.YYYY HH24:MI'),
        (SELECT COUNT(*) FROM itube_class_quiz_assignments x WHERE x.run_id=ru.id),
        (SELECT COUNT(*) FROM itube_class_quiz_assignments x WHERE x.run_id=ru.id AND x.submitted_at IS NOT NULL)
        FROM itube_class_quiz_runs ru
        JOIN itube_quizzes q ON q.id=ru.quiz_id
        JOIN news_app_new_video v ON v.id=q.video_id
        WHERE ru.class_id=? ORDER BY ru.id DESC LIMIT 40`, classID)
	if err != nil {
		http.Error(w, "Natijalarni yuklab bo'lmadi", 500)
		return
	}
	history := make([]classLessonHistory, 0)
	for rows.Next() {
		var x classLessonHistory
		err = rows.Scan(&x.ID, &x.VideoTitle, &x.VideoSlug, &x.State, &x.CreatedAt, &x.Total, &x.Done)
		if err != nil {
			break
		}
		history = append(history, x)
	}
	scanErr = rows.Err()
	rows.Close()
	if err != nil || scanErr != nil {
		http.Error(w, "Natijalarni o'qib bo'lmadi", 500)
		return
	}

	a.render(w, r, "classroom_lessons.html", map[string]any{
		"ClassName": className, "StudentCount": students,
		"Videos": videos, "History": history,
	})
}

func (a *App) classQuizNotice(w http.ResponseWriter, r *http.Request, code int, message string, runID int) {
	w.Header().Set("Cache-Control", "private, no-store")
	if _, err := a.ensureCSRFToken(w, r); err != nil {
		http.Error(w, "Sessiya xatosi", 500)
		return
	}
	w.WriteHeader(code)
	a.render(w, r, "classroom_quiz_notice.html", map[string]any{
		"Message": message, "RunID": runID,
	})
}

// A class teacher chooses no class/video/timer: those come from login, video
// and admin settings. The handler never trusts client-supplied quiz or class IDs.
func (a *App) classQuizOpenVideo(w http.ResponseWriter, r *http.Request) {
	classID, ok := a.classQuizSessionID(r)
	if !ok {
		http.Error(w, "Sinf hisobiga kiring", http.StatusForbidden)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	if err := r.ParseForm(); err != nil || !a.verifyCSRFToken(r) {
		http.Error(w, "Forma yoki CSRF xatosi", http.StatusBadRequest)
		return
	}
	videoID, err := classQuizID(r.PostFormValue("video_id"))
	if err != nil {
		http.Error(w, "Video topilmadi", 404)
		return
	}
	var quizID, seconds, questionCount int
	err = a.db.QueryRow(`SELECT q.id,q.seconds_per_student,
        (SELECT COUNT(DISTINCT LOWER(BTRIM(x.body))) FROM itube_quiz_questions x
           WHERE x.quiz_id=q.id AND x.review_status='approved')
        FROM itube_quizzes q JOIN news_app_new_video v ON v.id=q.video_id
        WHERE v.id=? AND v.status='PB' AND q.is_published=TRUE`, videoID).
		Scan(&quizID, &seconds, &questionCount)
	if errors.Is(err, sql.ErrNoRows) {
		a.classQuizNotice(w, r, 404, "Admin bu videoga hali test nashr qilmagan.", 0)
		return
	}
	if err != nil {
		http.Error(w, "Testni tekshirishda xato", 500)
		return
	}

	// One active classroom session at a time; always offer a link to continue.
	var activeID, activeQuizID int
	err = a.db.QueryRow(`SELECT id,quiz_id FROM itube_class_quiz_runs WHERE class_id=? AND state='active' ORDER BY id DESC LIMIT 1`, classID).Scan(&activeID, &activeQuizID)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		http.Error(w, "Faol mashg'ulotni tekshirib bo'lmadi", 500)
		return
	}
	if activeID > 0 {
		if activeQuizID == quizID {
			http.Redirect(w, r, classQuizRunURL(activeID), http.StatusSeeOther)
		} else {
			a.classQuizNotice(w, r, http.StatusConflict, "Sinfda boshqa videodars testi ochiq. Avval uni yakunlang yoki davom ettiring.", activeID)
		}
		return
	}

	var studentCount int
	if err := a.db.QueryRow(`SELECT COUNT(*) FROM students WHERE class_id=?`, classID).Scan(&studentCount); err != nil {
		http.Error(w, "O'quvchilar ro'yxatini tekshirib bo'lmadi", 500)
		return
	}
	required := classQuizQuestionRequirement(studentCount)
	if studentCount == 0 {
		a.classQuizNotice(w, r, http.StatusConflict, "Sinfga hali o'quvchilar biriktirilmagan. Maktab administratori ro'yxatni to'ldirishi kerak.", 0)
		return
	}
	if studentCount > classQuizMaxStudents {
		a.classQuizNotice(w, r, http.StatusConflict, "Sinf ro'yxati belgilangan chegaradan katta. Admin bilan bog'laning.", 0)
		return
	}
	if questionCount < required {
		a.classQuizNotice(w, r, http.StatusConflict,
			"Test tayyor emas: "+strconv.Itoa(studentCount)+" o'quvchi uchun "+strconv.Itoa(required)+
				" ta turli savol kerak, admin hozircha "+strconv.Itoa(questionCount)+" tasini tasdiqlagan.", 0)
		return
	}
	if !classQuizTimeValid(seconds) {
		http.Error(w, "Test vaqti noto'g'ri sozlangan", 500)
		return
	}

	// Reuse tested transactional assignment engine; user cannot select settings.
	r.PostForm.Set("class_id", strconv.Itoa(classID))
	r.PostForm.Set("quiz_id", strconv.Itoa(quizID))
	r.PostForm.Set("seconds", strconv.Itoa(seconds))
	if r.Form != nil {
		r.Form.Set("class_id", strconv.Itoa(classID))
		r.Form.Set("quiz_id", strconv.Itoa(quizID))
		r.Form.Set("seconds", strconv.Itoa(seconds))
	}
	a.classQuizCreate(w, r)
}

// Timer belongs to a published/draft video quiz and can be set only by staff.
func (a *App) classQuizAdminTime(w http.ResponseWriter, r *http.Request) {
	if !a.currentUserIsStaff(r) {
		http.Error(w, "Ruxsat yo'q", http.StatusForbidden)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	if err := r.ParseForm(); err != nil || !a.verifyCSRFToken(r) {
		http.Error(w, "Forma/CSRF xatosi", 400)
		return
	}
	videoID, err := classQuizID(r.PostFormValue("video_id"))
	if err != nil {
		http.Error(w, "Video noto'g'ri", 400)
		return
	}
	seconds, err := strconv.Atoi(strings.TrimSpace(r.PostFormValue("seconds")))
	if err != nil || !classQuizTimeValid(seconds) {
		http.Error(w, "15–300 soniya kiriting", 400)
		return
	}
	result, err := a.db.Exec(`UPDATE itube_quizzes SET seconds_per_student=? WHERE video_id=?`, seconds, videoID)
	if err != nil {
		http.Error(w, "Vaqtni saqlab bo'lmadi", 500)
		return
	}
	n, err := result.RowsAffected()
	if err != nil || n == 0 {
		http.Error(w, "Avval videoga test savolini qo'shing", 404)
		return
	}
	http.Redirect(w, r, "/admin/quizzes?video_id="+strconv.Itoa(videoID)+"&notice=time", http.StatusSeeOther)
}
