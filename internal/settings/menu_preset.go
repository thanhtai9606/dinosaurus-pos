package settings

// RetailVerticalHiddenMenuKeys are F&B screens hidden for supermarket-style tenant profiles.
var RetailVerticalHiddenMenuKeys = []string{
	"sales_pos",
	"dining_tables",
	"kitchen",
}

func retailVerticalMenuOverrides() map[string][]string {
	out := make(map[string][]string, len(RetailVerticalHiddenMenuKeys))
	for _, key := range RetailVerticalHiddenMenuKeys {
		out[key] = []string{}
	}
	return out
}

// MenuOverridesForBusinessVertical returns sidebar overrides when onboarding a tenant.
func MenuOverridesForBusinessVertical(vertical string) (map[string][]string, bool) {
	switch vertical {
	case "retail_fmcg", "electronics", "fashion":
		return retailVerticalMenuOverrides(), true
	default:
		return nil, false
	}
}