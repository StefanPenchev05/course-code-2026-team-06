package coordinationhttp

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/coordination/application"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/coordination/domain"
	identityhttp "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/interfaces/http"
)

// SponsorReportHandler serves sponsor reports to coordinators (FR21) and the
// public list of sponsors (FR22).
type SponsorReportHandler struct {
	service *application.SponsorReportService
	logger  *slog.Logger
}

func NewSponsorReports(service *application.SponsorReportService, logger *slog.Logger) *SponsorReportHandler {
	return &SponsorReportHandler{service: service, logger: logger}
}

func (h *SponsorReportHandler) RegisterRoutes(mux *http.ServeMux, auth *identityhttp.Handler) {
	coordinator := func(fn http.HandlerFunc) http.Handler { return auth.RequireAuthentication(auth.RequireCoordinator(fn)) }
	const path = "/api/v1/coordinator/sponsor-reports"
	mux.Handle("GET "+path, coordinator(h.list))
	mux.Handle("POST "+path, auth.RequireSameOrigin(coordinator(h.create)))
	mux.Handle("GET "+path+"/options", coordinator(h.options))
	mux.Handle("GET "+path+"/{id}/export", coordinator(h.export))
	// Everyone, also before signing in, sees which sponsors support Tutti.
	mux.HandleFunc("GET /api/v1/public/sponsors", h.sponsors)
}

func (h *SponsorReportHandler) fail(w http.ResponseWriter, r *http.Request, err error) {
	code := http.StatusInternalServerError
	switch {
	case errors.Is(err, errMalformed):
		code = http.StatusBadRequest
	case errors.Is(err, errContent):
		code = http.StatusUnsupportedMediaType
	case errors.Is(err, errTooLarge):
		code = http.StatusRequestEntityTooLarge
	case errors.Is(err, domain.ErrForbidden):
		code = http.StatusForbidden
	case errors.Is(err, domain.ErrSponsorReportNotFound):
		code = http.StatusNotFound
	case errors.Is(err, domain.ErrSponsorReportExists):
		code = http.StatusConflict
	case errors.Is(err, domain.ErrInvalid), errors.Is(err, domain.ErrSponsorReportChoice):
		code = http.StatusUnprocessableEntity
	}
	message := "internal server error"
	if code != http.StatusInternalServerError {
		message = err.Error()
	} else {
		h.logger.ErrorContext(r.Context(), "sponsor report request failed", "route", r.Pattern, "status", code)
	}
	write(w, code, struct {
		Error string `json:"error"`
	}{message})
}

func (h *SponsorReportHandler) options(w http.ResponseWriter, r *http.Request) {
	if r.URL.RawQuery != "" {
		h.fail(w, r, errMalformed)
		return
	}
	actor, _ := identityhttp.CurrentPrincipal(r.Context())
	options, err := h.service.Options(r.Context(), actor)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	write(w, http.StatusOK, struct {
		Data domain.SponsorReportOptions `json:"data"`
	}{options})
}

func (h *SponsorReportHandler) list(w http.ResponseWriter, r *http.Request) {
	p, err := flaggedUsersFilters(r.URL.RawQuery) // limit and offset only
	if err != nil {
		h.fail(w, r, err)
		return
	}
	actor, _ := identityhttp.CurrentPrincipal(r.Context())
	reports, err := h.service.List(r.Context(), actor, p.Limit, p.Offset)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	p.HasMore = len(reports) > p.Limit
	if p.HasMore {
		reports = reports[:p.Limit]
	}
	write(w, http.StatusOK, struct {
		Data       []domain.SponsorReport `json:"data"`
		Pagination pagination             `json:"pagination"`
	}{reports, p})
}

func (h *SponsorReportHandler) create(w http.ResponseWriter, r *http.Request) {
	in, err := read[struct {
		SponsorID  string `json:"sponsor_id"`
		SemesterID string `json:"semester_id"`
	}](w, r)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	actor, _ := identityhttp.CurrentPrincipal(r.Context())
	report, err := h.service.Create(r.Context(), actor, in.SponsorID, in.SemesterID)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	write(w, http.StatusCreated, struct {
		Data domain.SponsorReport `json:"data"`
	}{report})
}

// export downloads one stored report as CSV, without identifiers.
func (h *SponsorReportHandler) export(w http.ResponseWriter, r *http.Request) {
	if r.URL.RawQuery != "" {
		h.fail(w, r, errMalformed)
		return
	}
	actor, _ := identityhttp.CurrentPrincipal(r.Context())
	report, err := h.service.Get(r.Context(), actor, r.PathValue("id"))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="tutti-sponsor-report-`+report.PeriodStart+`.csv"`)
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(domain.SponsorReportCSV(report))
}

func (h *SponsorReportHandler) sponsors(w http.ResponseWriter, r *http.Request) {
	if r.URL.RawQuery != "" {
		h.fail(w, r, errMalformed)
		return
	}
	sponsors, err := h.service.Sponsors(r.Context())
	if err != nil {
		h.fail(w, r, err)
		return
	}
	write(w, http.StatusOK, struct {
		Data []domain.PublicSponsor `json:"data"`
	}{sponsors})
}
