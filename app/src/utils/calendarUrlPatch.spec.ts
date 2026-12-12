import { describe, expect, it } from 'vitest'
import { calendarUrlPatch } from './calendarUrlPatch'

const URL = 'https://calendar.google.com/calendar/ical/x/private-y/basic.ics'

describe('calendarUrlPatch', () => {
  it('sends the value for a new member, blank as null', () => {
    expect(calendarUrlPatch(null, URL)).toEqual({ calendar_url: URL })
    expect(calendarUrlPatch(undefined, '')).toEqual({ calendar_url: null })
  })

  it('sends the value when the record carried the key, so clearing it works', () => {
    expect(calendarUrlPatch({ calendar_url: URL }, '')).toEqual({ calendar_url: null })
    expect(calendarUrlPatch({ calendar_url: null }, URL)).toEqual({ calendar_url: URL })
  })

  it('leaves the field out when the record was fetched without it and nothing was typed', () => {
    // The API withheld the secret URL; a blank here is "unknown", not "cleared".
    expect(calendarUrlPatch({}, '')).toEqual({})
  })

  it('still sends a value typed over a withheld one', () => {
    expect(calendarUrlPatch({}, URL)).toEqual({ calendar_url: URL })
  })
})
