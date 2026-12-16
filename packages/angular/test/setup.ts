// The tests compile their host components just in time, which takes the compiler on the page.
// oxlint-disable-next-line import/no-unassigned-import
import '@angular/compiler'
import { provideZonelessChangeDetection } from '@angular/core'
import { getTestBed } from '@angular/core/testing'
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing'
import { afterEach, beforeEach } from 'vite-plus/test'

getTestBed().initTestEnvironment(BrowserTestingModule, platformBrowserTesting())

// Vitest has no globals here, so TestBed's own reset after each test is set up by hand: it destroys
// the test's components and takes them off the page.
beforeEach(() => {
  getTestBed().configureTestingModule({ providers: [provideZonelessChangeDetection()] })
})
afterEach(() => {
  getTestBed().resetTestingModule()
})
