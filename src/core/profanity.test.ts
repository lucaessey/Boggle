import { describe, expect, it } from 'vitest'
import { containsProfanity } from './profanity'

describe('shared profanity filter', () => {
  it.each([
    'fuck', 'shit', 'bitch', 'cunt', 'asshole', 'bastard', 'whore', 'slut',
    'nigger', 'nigga', 'faggot', 'retard', 'rape', 'nazi', 'piss', 'damn', 'hell', 'crap',
    'sh1t', 'SH!T', 'b!tch', 'a$$hole', 'f.u.c.k', 's h i t', 'f\u200buck',
    'ｆｕｃｋ', 'fück', 'fuuuuuck', 'PlayerFuck',
  ])('rejects %s', (text) => {
    expect(containsProfanity(text)).toBe(true)
  })

  it.each([
    'cat', 'dog', 'grape', 'grapes', 'grapefruit', 'drape', 'scrape', 'cockpit',
    'cocktail', 'peacock', 'hello', 'shell', 'class', 'classic', 'compass',
    'assassin', 'assistant', 'Scunthorpe', 'Dickinson', 'Wordsmith', 'Ace 123',
  ])('allows the innocent word/name %s', (text) => {
    expect(containsProfanity(text)).toBe(false)
  })
})
