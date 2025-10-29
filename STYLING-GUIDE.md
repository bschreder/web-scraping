# Styling Recommendations for Pages

## Overview

Based on the theme configuration and page structure, here are specific recommendations for styling `index.tsx` and `debug.tsx`.

## General Principles

1. **Use the theme colors consistently**: `primary-600` for interactive elements, `primary-700` for text/hover states
2. **Apply card styling**: Wrap sections in `.card` class or equivalent Tailwind classes
3. **Consistent spacing**: Use `space-y-6` for vertical spacing between sections
4. **Typography hierarchy**: Use defined heading sizes with primary colors
5. **Form elements**: Use `.input`, `.label`, or Tailwind equivalents

## index.tsx Styling Recommendations

### Current Structure
- Two-column layout (main content + sidebar)
- Form for scraping
- Results display
- Job runner
- Configuration panel

### Recommended Changes

```tsx
// Header section
<header className="page-header">
  <h1 className="page-title">Web Scraping App</h1>
  <p className="text-gray-600">
    Enter a URL and a question. We will fetch the page, return HTML + headers, and later
    prioritize links via LLM if the answer is not found.
  </p>
</header>

// Main container with better spacing
<div className="flex gap-6">
  <div className="flex-1 space-y-6">
    {/* Forms and results - already has space-y-6 ✓ */}
  </div>
  
  {/* Sidebar - add background card */}
  <aside className="w-80 shrink-0">
    <div className="card sticky top-6">
      <ConfigurationPanel ... />
    </div>
  </aside>
</div>

// Error messages - use alert classes
{error && (
  <div className="alert alert-error">{error}</div>
)}

// Or with Tailwind utilities:
{error && (
  <div className="rounded-lg border border-error-600 bg-error-50 p-4 text-error-700">
    <p className="font-medium">Error</p>
    <p className="text-sm">{error}</p>
  </div>
)}
```

### Component-Specific Recommendations

#### ScrapeForm Component
- Wrap in `.card` or `bg-white border rounded-lg p-6 shadow-sm`
- Use primary buttons: `btn btn-primary` or `bg-primary-600 hover:bg-primary-700 text-white`
- Add loading states with `opacity-50 cursor-not-allowed` when disabled

#### ResultDisplay Component
- Use `.card` for the container
- Section title: `section-title` or `text-lg font-semibold text-primary-700`
- Code blocks: `bg-gray-50 border border-gray-200 rounded p-4`

#### AnalysisDisplay Component
- Highlight answers in `bg-primary-50 border-l-4 border-primary-600 p-4`
- Use success color for found answers: `text-success-700`
- Links in `text-primary-600 hover:text-primary-700 underline`

## debug.tsx Styling Recommendations

### Current Structure
- Single column layout
- Chunk config display
- Health check displays

### Recommended Changes

```tsx
<main className="mx-auto max-w-3xl space-y-6 p-6">
  {/* Page header */}
  <header className="page-header">
    <h1 className="page-title">System Debug</h1>
    <p className="text-gray-600">
      Test connectivity to browser scraper and LLM services.
    </p>
  </header>

  {/* Chunk config - wrap in card */}
  <div className="card">
    <ChunkConfigDisplay ... />
  </div>

  {/* Health checks - wrap in cards */}
  <div className="card">
    <HealthCheckDisplay
      title="Browser Scraper"
      ...
    />
  </div>

  <div className="card">
    <HealthCheckDisplay
      title="LLM (Ollama)"
      ...
    />
  </div>
</main>
```

### Component-Specific Recommendations

#### ChunkConfigDisplay Component
- Title: `text-lg font-semibold text-primary-700 mb-4`
- Input ranges: Add visual feedback with `accent-primary-600`
- Values display: `text-sm font-mono bg-gray-50 px-2 py-1 rounded`

#### HealthCheckDisplay Component
- Status indicators:
  - Success: `bg-success-50 text-success-700 border-success-600`
  - Error: `bg-error-50 text-error-700 border-error-600`
  - Loading: `bg-primary-50 text-primary-700 border-primary-600`
- Button colors should use the specified color:
  - blue → `bg-primary-600 hover:bg-primary-700`
  - emerald → `bg-success-600 hover:bg-success-700`

## Shared Component Patterns

### Buttons

```tsx
// Primary action
<button className="btn btn-primary">
  Action
</button>

// Or with Tailwind:
<button className="rounded-lg bg-primary-600 px-4 py-2 font-medium text-white transition-colors hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">
  Action
</button>

// Secondary action
<button className="btn btn-secondary">
  Cancel
</button>

// Or with Tailwind:
<button className="rounded-lg border border-primary-600 bg-white px-4 py-2 font-medium text-primary-700 transition-colors hover:bg-primary-50 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2">
  Cancel
</button>
```

### Form Inputs

```tsx
<div className="section">
  <label htmlFor="url" className="label">
    URL
  </label>
  <input
    id="url"
    type="url"
    className="input"
    placeholder="https://example.com"
  />
</div>

// Or with Tailwind:
<div className="mb-4">
  <label htmlFor="url" className="mb-1 block text-sm font-medium text-gray-700">
    URL
  </label>
  <input
    id="url"
    type="url"
    className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
    placeholder="https://example.com"
  />
</div>
```

### Cards/Sections

```tsx
// Using custom class
<div className="card">
  <h2 className="section-title">Section Title</h2>
  {/* content */}
</div>

// Or with Tailwind:
<div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
  <h2 className="mb-4 text-lg font-semibold text-primary-700">Section Title</h2>
  {/* content */}
</div>
```

### Status/Alert Messages

```tsx
// Success
<div className="alert alert-success">
  Operation successful!
</div>

// Error
<div className="alert alert-error">
  {errorMessage}
</div>

// Warning
<div className="alert alert-warning">
  Please review your input.
</div>

// Or with Tailwind:
<div className="rounded-lg border border-success-600 bg-success-50 p-3 text-success-700">
  ✓ Operation successful!
</div>
```

## Color Usage Guide

### When to Use Each Color

**Primary Colors:**
- `primary-600`: Buttons, links, active states, icons
- `primary-700`: Hover states, headings, important text
- `primary-500`: Focus rings, borders
- `primary-100`: Light backgrounds, hover states on white
- `primary-50`: Very subtle backgrounds

**Semantic Colors:**
- `success-600`: Success messages, positive actions, "Check" buttons
- `error-600`: Error messages, destructive actions, validation errors
- `warning-600`: Warnings, caution messages

**Neutral Colors:**
- `gray-900`: Body text
- `gray-700`: Secondary text
- `gray-500`: Placeholder text, disabled text
- `gray-300`: Borders
- `gray-100`: Light backgrounds
- `gray-50`: Hover states on white

**Background Colors:**
- `background` (#FAFAFA): Page background (already applied)
- `surface` (white): Cards, modals, panels
- `surface-secondary` (#F9FAFB): Alternate panel backgrounds

## Accessibility Reminders

1. **Always use `primary-600` or darker for text on white backgrounds** (meets WCAG AA)
2. **Use `primary-400` only for decorative elements or backgrounds**, never for text
3. **Ensure buttons have visible focus states**: `focus:ring-2 focus:ring-primary-500`
4. **Maintain sufficient contrast** for all interactive elements
5. **Use semantic HTML**: `<main>`, `<nav>`, `<header>`, `<article>`, etc.
6. **Add labels to all form inputs** with `htmlFor` matching `id`

## Implementation Priority

### High Priority (Do First)
1. ✅ Add NotFound component
2. ✅ Add Roboto font
3. ✅ Add utility classes to styles.css
4. Add `.card` class to main sections in both pages
5. Update button styling to use primary colors consistently

### Medium Priority
6. Update form inputs with consistent styling
7. Add proper error/success message styling
8. Enhance HealthCheckDisplay with status colors

### Low Priority (Polish)
9. Add loading skeletons
10. Add hover effects to interactive elements
11. Add transitions to state changes
12. Consider dark mode (future enhancement)

## Next Steps

1. Review existing component files (ScrapeForm, ConfigurationPanel, etc.)
2. Apply `.card` and button classes where appropriate
3. Update component-specific styling to use theme colors
4. Test accessibility with keyboard navigation and screen readers
5. Verify all text meets contrast requirements
