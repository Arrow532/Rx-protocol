import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  splitProtocolHtmlIntoModules,
  splitTopLevelHtmlBlocks,
  isWarningSectionTitle,
  getSectionSemanticKind,
} from '../utils/protocolSections';

describe('Protocol HTML Section Splitter', () => {
  it('splits multi-heading HTML into structured clinical modules while preserving subheadings', () => {
    const html = [
      '<h1>Initial Assessment</h1>',
      '<p>Check ABCs and vital signs.</p>',
      '<h3>Bedside Labs</h3>',
      '<ul><li>CBG</li><li>VBG</li></ul>',
      '<h1>Management</h1>',
      '<p>Administer first-line therapy.</p>',
      '<h1>Red Flags &amp; Warnings</h1>',
      '<p>Escalate immediately if hypotensive.</p>',
    ].join('');

    const modules = splitProtocolHtmlIntoModules(html, 'sec1');
    assert.equal(modules.length, 3);

    assert.equal(modules[0].title, 'Initial Assessment');
    assert.equal(modules[0].isWarning, false);
    assert.ok(modules[0].html.includes('<h3>Bedside Labs</h3>'));
    assert.ok(modules[0].html.includes('<li>CBG</li>'));

    assert.equal(modules[1].title, 'Management');
    assert.equal(modules[1].isWarning, false);
    assert.ok(modules[1].html.includes('Administer first-line therapy.'));

    assert.equal(modules[2].title, 'Red Flags & Warnings');
    assert.equal(modules[2].isWarning, true);
    assert.ok(modules[2].html.includes('Escalate immediately if hypotensive.'));
  });

  it('splits 1 H1 + multiple H3 protocols and standalone bold headings', () => {
    const h1PlusH3 = [
      '<h1>Overview</h1>',
      '<p>Acute emergency care.</p>',
      '<h3>Investigations</h3>',
      '<p>CBC, CRP, RFT.</p>',
      '<h3>Antibiotic Regimen</h3>',
      '<p>Start empiric IV therapy.</p>',
    ].join('');

    const h3Modules = splitProtocolHtmlIntoModules(h1PlusH3, 'sec-h3');
    assert.equal(h3Modules.length, 3);
    assert.equal(h3Modules[0].title, 'Overview');
    assert.equal(h3Modules[1].title, 'Investigations');
    assert.equal(h3Modules[2].title, 'Antibiotic Regimen');

    const boldHtml = [
      '<p><strong>Diagnosis:</strong></p>',
      '<p>Clinical history and exam.</p>',
      '<p><strong>Management</strong></p>',
      '<p><strong>Inj. Ceftriaxone 1g</strong><br/>&nbsp;&nbsp;&nbsp;&nbsp;1 vial I/V BD</p>',
    ].join('');

    const boldModules = splitProtocolHtmlIntoModules(boldHtml, 'sec-bold');
    assert.equal(boldModules.length, 2);
    assert.equal(boldModules[0].title, 'Diagnosis');
    assert.equal(boldModules[1].title, 'Management');
    assert.ok(boldModules[1].html.includes('Inj. Ceftriaxone 1g'));

    const wrapperHtml = [
      '<h1>Sepsis Management</h1>',
      '<h2>Initial Resuscitation</h2>',
      '<p>Give crystalloids.</p>',
      '<h2>Antimicrobials</h2>',
      '<p>Broad-spectrum IV within 1 hour.</p>',
    ].join('');
    const wrapperModules = splitProtocolHtmlIntoModules(wrapperHtml, 'sec-wrap');
    assert.equal(wrapperModules.length, 2);
    assert.equal(wrapperModules[0].title, 'Initial Resuscitation');
    assert.equal(wrapperModules[1].title, 'Antimicrobials');
  });

  it('keeps headingless HTML as a single untitled module', () => {
    const html = '<p>Standard supportive care.</p><ul><li>Hydration</li></ul>';
    const modules = splitProtocolHtmlIntoModules(html, 'sec2');
    assert.equal(modules.length, 1);
    assert.equal(modules[0].title, null);
    assert.equal(modules[0].isWarning, false);
    assert.equal(modules[0].checklistOffset, 0);
  });

  it('tracks cumulative checklistOffset across split modules', () => {
    const html = [
      '<h1>Phase 1</h1>',
      '<ul class="clinical-checklist"><li>Step A</li></ul>',
      '<ul class="clinical-checklist"><li>Step B</li></ul>',
      '<h1>Phase 2</h1>',
      '<ul class="clinical-checklist"><li>Step C</li></ul>',
      '<h1>Phase 3</h1>',
      '<p>Follow up.</p>',
    ].join('');

    const modules = splitProtocolHtmlIntoModules(html, 'sec3');
    assert.equal(modules.length, 3);
    assert.equal(modules[0].checklistCount, 2);
    assert.equal(modules[0].checklistOffset, 0);

    assert.equal(modules[1].checklistCount, 1);
    assert.equal(modules[1].checklistOffset, 2);

    assert.equal(modules[2].checklistCount, 0);
    assert.equal(modules[2].checklistOffset, 3);
  });

  it('splits top-level HTML blocks accurately', () => {
    const blocks = splitTopLevelHtmlBlocks(
      '<p>Intro</p><div><p>Nested</p></div><ul><li>One</li></ul>'
    );
    assert.equal(blocks.length, 3);
    assert.equal(blocks[0], '<p>Intro</p>');
    assert.equal(blocks[1], '<div><p>Nested</p></div>');
    assert.equal(blocks[2], '<ul><li>One</li></ul>');
  });

  it('identifies warning titles and semantic section kinds accurately', () => {
    assert.equal(isWarningSectionTitle('Contraindications'), true);
    assert.equal(isWarningSectionTitle('⚠ Critical Alerts'), true);
    assert.equal(isWarningSectionTitle('Dosing & Administration'), false);

    assert.equal(getSectionSemanticKind('Initial Assessment'), 'assessment');
    assert.equal(getSectionSemanticKind('Laboratory Workup'), 'labs');
    assert.equal(getSectionSemanticKind('Emergency Management'), 'management');
    assert.equal(getSectionSemanticKind('Antibiotic Regimen'), 'medication');
    assert.equal(getSectionSemanticKind('Red Flags & Precautions'), 'warning');
  });
});
