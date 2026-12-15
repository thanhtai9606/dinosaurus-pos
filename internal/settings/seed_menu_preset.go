package settings

import (
	"context"
	"encoding/json"
	"errors"

	"dinosaurus-pos/internal/settings/repository"
	"dinosaurus-pos/internal/tenant"
	"dinosaurus-pos/pkg/logger"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// MenuPresetSeeder applies vertical-specific menu overrides for new tenants.
type MenuPresetSeeder struct {
	repo repository.Querier
	log  logger.ILogger
}

func NewMenuPresetSeeder(repo repository.Querier, log logger.ILogger) *MenuPresetSeeder {
	return &MenuPresetSeeder{repo: repo, log: log}
}

func (s *MenuPresetSeeder) SeedForVertical(ctx context.Context, tenantID uuid.UUID, vertical string) error {
	overrides, ok := MenuOverridesForBusinessVertical(vertical)
	if !ok || len(overrides) == 0 {
		return nil
	}
	ctx = tenant.WithID(ctx, tenantID)
	if _, err := s.repo.GetSettingByKey(ctx, settingKeyMenuRoleAccess); err == nil {
		return nil
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	raw, err := json.Marshal(overrides)
	if err != nil {
		return err
	}
	if _, err := s.repo.UpsertSetting(ctx, repository.UpsertSettingParams{
		Key:   settingKeyMenuRoleAccess,
		Value: string(raw),
	}); err != nil {
		s.log.Warnf("seed menu preset for tenant %s: %v", tenantID, err)
		return err
	}
	s.log.Infof("Applied retail menu preset for tenant %s (vertical=%s)", tenantID, vertical)
	return nil
}