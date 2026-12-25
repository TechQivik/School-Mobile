import { ChangeDetectionStrategy, ChangeDetectorRef, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  IonBackButton, IonButton, IonButtons, IonCheckbox, IonContent, IonHeader, IonInput, IonItem, IonList, IonSelect,
  IonSelectOption, IonSpinner, IonTextarea, IonIcon, IonTitle, IonToolbar, NavController,
} from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { Field, REF_SOURCES, RefSource, checkField, findModule, normalizeTime, singular } from '../../core/modules';
import { NamesService } from '../../core/names.service';
import { FilesService } from '../../core/files.service';

import { FamilyService } from '../../core/family.service';

@Component({
  selector: 'app-module-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonList, IonItem, IonInput, IonTextarea,
    IonSelect, IonSelectOption, IonCheckbox, IonButton, IonSpinner, IonIcon],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-back-button [defaultHref]="'/m/' + mod?.key" text="" /></ion-buttons>
        <ion-title>{{ editId ? 'Edit' : 'New' }} {{ oneNow() }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @if (mod) {
        <form class="tq-page" (ngSubmit)="save()">
          <div class="intro">
            <div class="ico"><ion-icon [name]="mod.icon" /></div>
            <div><h2>{{ editId ? 'Edit' : 'Add' }} {{ oneNow() }}</h2><p>{{ loadingItem() ? 'Loading…' : (mod.intro && !editId ? mod.intro + ' ' : '') + 'Fields marked * are required.' }}</p></div>
          </div>
          <div class="tq-card tq-pad">
          @if (isAdmin && !editId && branches().length > 1) {
            <ion-select class="tq-input" fill="outline" label="Branch" labelPlacement="floating" interface="action-sheet" [(ngModel)]="branchId" name="branchId">
              @for (b of branches(); track b._id) { <ion-select-option [value]="b._id">{{ b.name }}</ion-select-option> }
            </ion-select>
          }
          @if (parentLeave) {
            @if (family.loaded() && !family.children().length) {
              <div class="warn"><ion-icon name="alert-circle-outline" /> Your account isn’t linked to a child yet. Please ask the school office to link it.</div>
            } @else {
              <ion-select class="tq-input" fill="outline" label="Child *" labelPlacement="floating" interface="action-sheet" placeholder="Choose your child"
                [(ngModel)]="childId" name="childId">
                @for (c of family.children(); track c._id) { <ion-select-option [value]="c._id">{{ c.name }}{{ c.className ? ' · ' + c.className : '' }}</ion-select-option> }
              </ion-select>
            }
          }
          @for (f of fields; track f.key) {
            @if (visible(f)) {
            @switch (f.type) {
              @case ('ref') {
                @if (refs()[f.ref!] === undefined) {
                  <ion-select class="tq-input" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="floating" disabled placeholder="Loading…" />
                } @else if (refs()[f.ref!]!.length) {
                  <ion-select class="tq-input" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="floating" interface="action-sheet" placeholder="Choose"
                    [(ngModel)]="model[f.key]" (ngModelChange)="changed(f)" [name]="f.key">
                    @for (o of refOptions(f); track o._id) { <ion-select-option [value]="refValue(f, o)">{{ refLabel(f, o) }}</ion-select-option> }
                  </ion-select>
                } @else {
                  <div class="warn small"><ion-icon name="alert-circle-outline" /><span><b>{{ f.label }}{{ f.required ? ' *' : '' }}:</b> {{ refEmpty(f) }}</span></div>
                }
              }
              @case ('applicant') {
                @if (isTeacher && !editId) {
                  <div class="locked"><span>Leave for</span><b>{{ ownTeacher() ? 'You · ' + ownTeacher()!.name : ownTeacher() === null ? 'Your teacher profile is not linked to this login. Ask the school office.' : 'Loading…' }}</b></div>
                } @else {
                @if (editId) {
                  <div class="locked"><span>Leave for</span><b>{{ model['applicantType'] === 'STAFF' ? 'Staff' : 'Student' }} · {{ model['applicantName'] || '—' }}</b></div>
                } @else {
                  <div class="seg-label">Leave for *</div>
                  <div class="seg" role="radiogroup" aria-label="Leave for">
                    <button type="button" role="radio" [attr.aria-checked]="model['applicantType'] === 'STUDENT'" [class.on]="model['applicantType'] === 'STUDENT'" (click)="setApplicantType('STUDENT')">
                      <ion-icon name="school-outline" /> Student</button>
                    <button type="button" role="radio" [attr.aria-checked]="model['applicantType'] === 'STAFF'" [class.on]="model['applicantType'] === 'STAFF'" (click)="setApplicantType('STAFF')">
                      <ion-icon name="person-outline" /> Staff</button>
                  </div>
                  @if (model['applicantType'] === 'STAFF') {
                    @if (refs()['teachers'] === undefined) {
                      <ion-select class="tq-input" fill="outline" label="Staff member *" labelPlacement="floating" disabled placeholder="Loading…" />
                    } @else if (refs()['teachers']!.length) {
                      <ion-select class="tq-input" fill="outline" label="Staff member *" labelPlacement="floating" interface="action-sheet" placeholder="Choose"
                        [(ngModel)]="model['applicantId']" (ngModelChange)="clearErr('applicantId')" name="staffPick">
                        @for (t of refs()['teachers']; track t._id) { <ion-select-option [value]="t._id">{{ teacherLabel(t) }}</ion-select-option> }
                      </ion-select>
                    } @else { <div class="warn small"><ion-icon name="alert-circle-outline" /><span>No staff yet. Add one in Teachers first.</span></div> }
                  }
                  @if (model['applicantType'] === 'STUDENT') {
                    @if (refs()['academic-years']?.length === 0) {
                      <div class="warn small"><ion-icon name="alert-circle-outline" /><span>No academic years yet. Add one in Academic years first.</span></div>
                    } @else {
                      <ion-select class="tq-input" fill="outline" label="Academic year *" labelPlacement="floating" interface="action-sheet" placeholder="Choose"
                        [(ngModel)]="model['academicYearId']" (ngModelChange)="pickYear()" name="yearPick">
                        @for (y of refs()['academic-years'] || []; track y._id) { <ion-select-option [value]="y._id">{{ y.name }}{{ y.isCurrent ? ' (current)' : '' }}</ion-select-option> }
                      </ion-select>
                    }
                    @if (model['academicYearId']) {
                      @if (yearClasses().length) {
                        <ion-select class="tq-input" fill="outline" label="Class *" labelPlacement="floating" interface="action-sheet" placeholder="Choose"
                          [(ngModel)]="model['classId']" (ngModelChange)="pickClass()" name="classPick">
                          @for (c of yearClasses(); track c._id) { <ion-select-option [value]="c._id">{{ clsLabel(c) }}</ion-select-option> }
                        </ion-select>
                      } @else { <div class="warn small"><ion-icon name="alert-circle-outline" /><span>No classes in this academic year.</span></div> }
                    }
                    @if (model['classId']) {
                      @if (classStudents() === null) {
                        <ion-select class="tq-input" fill="outline" label="Student *" labelPlacement="floating" disabled placeholder="Loading students…" />
                      } @else if (classStudents()!.length) {
                        <ion-select class="tq-input" fill="outline" label="Student *" labelPlacement="floating" interface="action-sheet" placeholder="Choose"
                          [(ngModel)]="model['applicantId']" (ngModelChange)="clearErr('applicantId')" name="studentPick">
                          @for (st of classStudents(); track st._id) { <ion-select-option [value]="st._id">{{ studentLabel(st) }}</ion-select-option> }
                        </ion-select>
                      } @else { <div class="warn small"><ion-icon name="alert-circle-outline" /><span>No students in this class.</span></div> }
                    }
                  }
                }
              }
              }
              @case ('time') {
                <ion-input class="tq-input" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="stacked" type="time"
                  [(ngModel)]="model[f.key]" (ngModelChange)="changed(f)" [name]="f.key" [class.bad]="!!errors()[f.key]" />
              }
              @case ('lines') {
                <div class="lines">
                  <div class="lh"><b>{{ f.label }}</b><span>{{ (model[f.key] || []).length }} row(s)</span></div>
                  @for (row of model[f.key] || []; track $index; let ri = $index) {
                    <div class="row">
                      <div class="rh"><span>#{{ ri + 1 }}</span><ion-button fill="clear" size="small" color="danger" (click)="removeRow(f, ri)" [attr.aria-label]="'Remove row ' + (ri + 1)"><ion-icon slot="icon-only" name="trash-outline" /></ion-button></div>
                      @for (c of f.sub; track c.key) {
                        @if (c.type === 'ref') {
                          <ion-select class="tq-input" fill="outline" [label]="c.label + (c.required ? ' *' : '')" labelPlacement="floating" interface="action-sheet" placeholder="Choose"
                            [(ngModel)]="row[c.key]" (ngModelChange)="clearErr(f.key + ri + c.key)" [name]="f.key + ri + c.key" [class.bad]="!!errors()[f.key + ri + c.key]">
                            @for (o of refs()[c.ref!] || []; track o._id) { <ion-select-option [value]="o._id">{{ refLabel(c, o) }}</ion-select-option> }
                          </ion-select>
                        } @else {
                          <ion-input class="tq-input" fill="outline" [label]="c.label + (c.required ? ' *' : '')" labelPlacement="stacked"
                            [type]="c.type === 'number' ? 'number' : c.type === 'date' ? 'date' : 'text'" [inputmode]="c.type === 'number' ? 'decimal' : 'text'"
                            [(ngModel)]="row[c.key]" (ngModelChange)="clearErr(f.key + ri + c.key)" [name]="f.key + ri + c.key" [class.bad]="!!errors()[f.key + ri + c.key]" />
                        }
                        @if (errors()[f.key + ri + c.key]) { <div class="ferr sub">{{ errors()[f.key + ri + c.key] }}</div> }
                      }
                    </div>
                  }
                  <ion-button fill="outline" size="small" class="addrow" (click)="addRow(f)"><ion-icon slot="start" name="add-outline" />Add row</ion-button>
                </div>
              }
              @case ('multiref') {
                @if (refs()[f.ref!] === undefined) {
                  <ion-select class="tq-input" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="floating" disabled placeholder="Loading…" />
                } @else if (refs()[f.ref!]!.length) {
                  <ion-select class="tq-input" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="floating" [multiple]="true" interface="alert" placeholder="Choose one or more"
                    [(ngModel)]="model[f.key]" (ngModelChange)="changed(f)" [name]="f.key" [interfaceOptions]="{ header: f.label }">
                    @for (o of refs()[f.ref!]; track o._id) { <ion-select-option [value]="o._id">{{ refLabel(f, o) }}</ion-select-option> }
                  </ion-select>
                } @else {
                  <div class="warn small"><ion-icon name="alert-circle-outline" /><span><b>{{ f.label }}:</b> {{ refEmpty(f) }}</span></div>
                }
              }
              @case ('month') {
                <ion-input class="tq-input" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="stacked" type="month"
                  [(ngModel)]="model[f.key]" (ngModelChange)="changed(f)" [name]="f.key" />
              }
              @case ('classStudent') {
                @if (editId) {
                  <div class="locked"><span>{{ f.label }}</span><b>{{ studentName(model['studentId']) }}{{ model['classId'] ? ' · ' + className(model['classId']) : '' }}</b></div>
                } @else {
                  @if (refs()['classes']?.length === 0) {
                    <div class="warn small"><ion-icon name="alert-circle-outline" /><span>{{ refEmptyOf('classes') }}</span></div>
                  } @else {
                    <ion-select class="tq-input" fill="outline" label="Class *" labelPlacement="floating" interface="action-sheet" placeholder="Choose"
                      [(ngModel)]="model['classId']" (ngModelChange)="pickClassFor(f)" name="csClass" [disabled]="refs()['classes'] === undefined">
                      @for (c of refs()['classes'] || []; track c._id) { <ion-select-option [value]="c._id">{{ clsLabel(c) }}</ion-select-option> }
                    </ion-select>
                  }
                  @if (model['classId']) {
                    @if (classStudents() === null) {
                      <ion-select class="tq-input" fill="outline" label="Student *" labelPlacement="floating" disabled placeholder="Loading students…" />
                    } @else if (classStudents()!.length) {
                      <ion-select class="tq-input" fill="outline" label="Student *" labelPlacement="floating" interface="action-sheet" placeholder="Choose"
                        [(ngModel)]="model['studentId']" (ngModelChange)="clearErr(f.key)" name="csStudent">
                        @for (st of classStudents(); track st._id) { <ion-select-option [value]="st._id">{{ studentLabel(st) }}</ion-select-option> }
                      </ion-select>
                    } @else { <div class="warn small"><ion-icon name="alert-circle-outline" /><span>No active students in this class.</span></div> }
                  }
                }
              }
              @case ('studentsMulti') {
                <div class="grp">
                  <div class="gl">{{ f.label }}{{ f.required ? ' *' : '' }}</div>
                  <ion-select class="tq-input" fill="outline" label="Class" labelPlacement="floating" interface="action-sheet" placeholder="Choose a class to add students from"
                    [(ngModel)]="pickClassId" (ngModelChange)="loadPickStudents([pickClassId])" name="smClass">
                    @for (c of refs()['classes'] || []; track c._id) { <ion-select-option [value]="c._id">{{ clsLabel(c) }}</ion-select-option> }
                  </ion-select>
                  @if (pickClassId) {
                    <div class="ticks">
                      @if (pickStudents() === null) { <div class="muted">Loading students…</div> }
                      @else if (!pickStudents()!.length) { <div class="muted">No students in this class.</div> }
                      @for (st of pickStudents() || []; track st._id) {
                        <label class="tick" [class.off]="takenByOther(f.key, st)"><input type="checkbox" [checked]="isPicked(f.key, st._id)" [disabled]="takenByOther(f.key, st)" (change)="togglePick(f, st._id)" /> {{ studentLabel(st) }}@if (takenByOther(f.key, st)) { <small> · mapped to another parent</small> }</label>
                      }
                    </div>
                  }
                  <div class="muted">{{ (model[f.key] || []).length }} selected{{ (model[f.key] || []).length ? ': ' + pickedNames(f.key) : '' }}</div>
                </div>
              }
              @case ('invoiceStudents') {
                <div class="grp">
                  <div class="gl">{{ f.label }} *</div>
                  <div class="ticks">
                    @if (refs()['classes'] === undefined) { <div class="muted">Loading classes…</div> }
                    @for (c of refs()['classes'] || []; track c._id) {
                      <label class="tick"><input type="checkbox" [checked]="(model['classIds'] || []).includes(c._id)" (change)="toggleInvoiceClass(c._id)" /> {{ clsLabel(c) }}</label>
                    }
                  </div>
                  @if ((model['classIds'] || []).length) {
                    <div class="bar"><span>Students</span><button type="button" class="link" (click)="pickAllStudents(f)">{{ allPicked(f) ? 'Clear all' : 'Select all' }}</button></div>
                    <div class="ticks">
                      @if (pickStudents() === null) { <div class="muted">Loading students…</div> }
                      @else if (!pickStudents()!.length) { <div class="muted">No active students in these classes.</div> }
                      @for (st of pickStudents() || []; track st._id) {
                        <label class="tick"><input type="checkbox" [checked]="isPicked(f.key, st._id)" (change)="togglePick(f, st._id)" /> {{ studentLabel(st) }} · {{ className(st.classId) }}</label>
                      }
                    </div>
                  }
                  <div class="muted">{{ (model['classIds'] || []).length }} class(es) · {{ (model[f.key] || []).length }} student(s) selected</div>
                </div>
              }
              @case ('teacherAuto') {
                <div class="locked"><span>{{ f.label }} *</span><b>{{ autoTeacher().text }}</b></div>
              }
              @case ('certs') {
                <div class="grp">
                  <div class="gl">{{ f.label }}</div>
                  @for (c of savedCerts(); track c.certificateId || $index) {
                    <div class="cert"><ion-icon name="document-attach-outline" /><span class="grow">{{ c.name }}{{ c.institution ? ' · ' + c.institution : '' }}{{ c.year ? ' · ' + c.year : '' }}</span>
                      <button type="button" class="link" (click)="openCert(c)">Open</button><button type="button" class="link red" (click)="removeCert(c, $index)">Remove</button></div>
                  }
                  @for (c of newCerts(); track $index) {
                    <div class="cert new"><ion-icon name="document-outline" /><span class="grow">{{ c.name }}{{ c.institution ? ' · ' + c.institution : '' }}{{ c.year ? ' · ' + c.year : '' }} <small>({{ c.fileName }})</small></span>
                      <button type="button" class="link red" (click)="dropNewCert($index)">Remove</button></div>
                  }
                  <label class="pickfile"><input type="file" accept="application/pdf,image/jpeg,image/png" (change)="addCert($event)" hidden /><ion-icon name="add-outline" /> Add certificate (PDF, JPG or PNG, up to 4 MB)</label>
                </div>
              }
              @case ('chips') {
                <div class="grp">
                  <div class="gl">{{ f.label }}{{ f.required ? ' *' : '' }}</div>
                  <div class="chipset" role="group" [attr.aria-label]="f.label">
                    @for (o of f.options; track o) {
                      <button type="button" class="chipbtn" [class.on]="(model[f.key] || []).includes(o)" [attr.aria-pressed]="(model[f.key] || []).includes(o)" (click)="toggleChip(f, o)">{{ f.labels?.[o] || o }}</button>
                    }
                  </div>
                </div>
              }
              @case ('datetime') {
                <ion-input class="tq-input" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="stacked" type="datetime-local"
                  [(ngModel)]="model[f.key]" (ngModelChange)="changed(f)" [name]="f.key" />
              }
              @case ('password') {
                <div class="pwrow">
                  <ion-input class="tq-input grow" fill="outline" [label]="f.label + (f.required && !editId ? ' *' : '')" labelPlacement="stacked" [type]="showPw() ? 'text' : 'password'"
                    autocomplete="new-password" [(ngModel)]="model[f.key]" (ngModelChange)="changed(f)" [name]="f.key" />
                  <button type="button" class="link" (click)="showPw.set(!showPw())">{{ showPw() ? 'Hide' : 'Show' }}</button>
                  <button type="button" class="link" (click)="genPassword(f)">Generate</button>
                </div>
              }
              @case ('gallery') {
                <div class="gal" data-testid="gallery">
                  <div class="gl">{{ f.label }} ({{ (model[f.key] || []).length }}/8)</div>
                  <div class="gal-grid">
                    @for (src of model[f.key] || []; track $index) {
                      <div class="gal-item"><img [src]="src" alt="" /><button type="button" (click)="removeGallery(f, $index)" aria-label="Remove photo">×</button></div>
                    }
                    @if ((model[f.key] || []).length < 8) {
                      <label class="gal-add"><input type="file" accept="image/png,image/jpeg,image/webp" multiple (change)="pickGallery(f, $event)" hidden /><ion-icon name="image-outline" /><span>Add photos</span></label>
                    }
                  </div>
                  <small class="muted">Up to 8 photos. Made smaller automatically.</small>
                </div>
              }
              @case ('photo') {
                <div class="photo">
                  <div class="ph" [class.has]="!!model[f.key]">
                    @if (model[f.key]) { <img [src]="model[f.key]" [alt]="f.label" /> } @else { <ion-icon name="person-outline" /> }
                  </div>
                  <div class="pa">
                    <div class="gl">{{ f.label }}</div>
                    <div class="pb">
                      <label class="link"><input type="file" accept="image/png,image/jpeg" (change)="pickPhoto(f, $event)" hidden />{{ model[f.key] ? 'Change photo' : 'Add photo' }}</label>
                      @if (model[f.key]) { <button type="button" class="link red" (click)="model[f.key] = ''; changed(f)">Remove</button> }
                    </div>
                    <small class="muted">PNG or JPG. Made smaller automatically.</small>
                  </div>
                </div>
              }
              @case ('select') {
                <ion-select class="tq-input" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="floating" interface="action-sheet"
                  [(ngModel)]="model[f.key]" (ngModelChange)="changed(f)" [name]="f.key">
                  @for (o of f.options; track o) { <ion-select-option [value]="o">{{ f.labels?.[o] || o }}</ion-select-option> }
                </ion-select>
              }
              @case ('textarea') {
                <ion-textarea class="tq-input" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="floating" [autoGrow]="true" rows="3"
                  [(ngModel)]="model[f.key]" (ngModelChange)="changed(f)" [name]="f.key" />
              }
              @case ('checkbox') {
                <ion-list><ion-item lines="none"><ion-checkbox [(ngModel)]="model[f.key]" (ngModelChange)="changed(f)" [name]="f.key">{{ f.label }}</ion-checkbox></ion-item></ion-list>
              }
              @default {
                <ion-input class="tq-input" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="stacked"
                  [type]="f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'"
                  [inputmode]="f.type === 'number' ? 'decimal' : 'text'" [(ngModel)]="model[f.key]" (ngModelChange)="changed(f)" [name]="f.key" />
              }
            }
            }
            @if (errors()[f.key]) {
              <div class="ferr" role="alert"><ion-icon name="alert-circle-outline" />{{ errors()[f.key] }}</div>
            } @else if (f.key === 'rollNo' && rollInfo()) {
              <div class="fhint roll">
                <span>{{ rollInfo()!.text }}</span>
                @if (rollInfo()!.next) { <button type="button" (click)="useRoll(rollInfo()!.next!)">Use {{ rollInfo()!.next }}</button> }
              </div>
            } @else if (f.hint && visible(f)) {
              <div class="fhint">{{ f.hint }}</div>
            }
          }
          </div>
          @if (formError()) {
            <div class="formerr" role="alert"><ion-icon name="alert-circle-outline" /><span>{{ formError() }}</span></div>
          }
          <ion-button expand="block" type="submit" [disabled]="busy()" class="submit tq-btn tq-btn-gradient">
            @if (busy()) { <ion-spinner name="crescent" /> } @else { Save }
          </ion-button>
        </form>
      }
    </ion-content>
  `,
  styles: `
    .gal .gl { font-weight: 700; font-size: 13px; color: #475569; margin: 4px 0 8px; } .gal-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
    .gal-item { position: relative; aspect-ratio: 1; border-radius: 12px; overflow: hidden; background: #eef2f7; } .gal-item img { width: 100%; height: 100%; object-fit: cover; }
    .gal-item button { position: absolute; top: 3px; right: 3px; width: 22px; height: 22px; border: 0; border-radius: 50%; background: rgba(15,23,42,.7); color: #fff; font-size: 15px; line-height: 1; }
    .gal-add { aspect-ratio: 1; border: 2px dashed #c7d6f5; border-radius: 12px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; color: #1447e6; font-size: 11px; font-weight: 700; background: #f5f8ff; }
    .gal-add ion-icon { font-size: 22px; }
    .chipset { display: flex; flex-wrap: wrap; gap: 8px; }
    .chipbtn { min-width: 52px; height: 40px; padding: 0 14px; border-radius: 12px; border: 1.5px solid var(--tq-border); background: #fff; font: inherit; font-weight: 650; font-size: 14px; color: #334155; transition: all .18s ease; }
    .chipbtn.on { background: var(--tq-blue); border-color: transparent; color: #fff; box-shadow: 0 6px 14px rgba(20,71,230,.22); transform: translateY(-1px); }
    .pwrow { display: flex; align-items: flex-end; gap: 10px; } .pwrow .grow { flex: 1; } .pwrow .link { padding-bottom: 14px; }
    .photo { display: flex; align-items: center; gap: 14px; padding: 4px 0; }
    .ph { width: 76px; height: 76px; flex: none; border-radius: 50%; background: #eef2f7; display: grid; place-items: center; font-size: 30px; color: #94a3b8; overflow: hidden; border: 3px solid #fff; box-shadow: 0 4px 14px rgba(15,23,42,.1); }
    .ph img { width: 100%; height: 100%; object-fit: cover; } .pa { display: grid; gap: 4px; } .pb { display: flex; gap: 14px; }
    .intro { display: flex; gap: 12px; align-items: center; margin: 4px 2px 14px; }
    .intro .ico { width: 46px; height: 46px; border-radius: 14px; display: grid; place-items: center; font-size: 22px; background: #eef3ff; color: var(--tq-blue); }
    .intro h2 { margin: 0; font-size: 18px; font-weight: 750; letter-spacing: -0.3px; }
    .intro p { margin: 2px 0 0; font-size: 13px; color: var(--tq-muted); }
    .tq-card ion-input:last-child, .tq-card ion-textarea:last-child, .tq-card ion-select:last-child { margin-bottom: 0; }
    .submit { margin-top: 16px; }
    .warn { display: flex; gap: 10px; align-items: flex-start; padding: 12px; margin-bottom: 14px; border-radius: 12px; background: #fff8eb; color: #92400e; font-size: 13.5px; }
    .warn ion-icon { font-size: 20px; flex: 0 0 20px; }
    .warn.small { font-size: 13px; }
    .lines { margin: 4px 0 14px; padding: 12px; border: 1px dashed #cbd5e1; border-radius: 14px; background: #f8fafc; }
    .lh { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; font-size: 14px; }
    .lh span { font-size: 12px; color: var(--tq-muted); }
    .row { background: #fff; border: 1px solid var(--tq-border); border-radius: 12px; padding: 6px 10px 2px; margin-bottom: 10px; }
    .rh { display: flex; justify-content: space-between; align-items: center; font-size: 12px; font-weight: 700; color: var(--tq-muted); }
    .addrow { --border-radius: 10px; }
    .seg-label { font-size: 13px; font-weight: 650; color: #334155; margin: 2px 2px 8px; }
    .seg { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 14px; }
    .seg button { display: flex; align-items: center; justify-content: center; gap: 6px; padding: 12px; border-radius: 12px; border: 1.5px solid var(--tq-border);
      background: #fff; font: inherit; font-weight: 650; font-size: 14.5px; color: #475569; }
    .seg button.on { border-color: var(--tq-blue); background: #eef3ff; color: var(--tq-blue); }
    .seg ion-icon { font-size: 18px; }
    .locked { display: flex; flex-direction: column; gap: 2px; padding: 12px 14px; margin-bottom: 14px; border-radius: 12px; background: #f4f7fc; border: 1px solid var(--tq-border); }
    .locked span { font-size: 12px; color: var(--tq-muted); } .locked b { font-size: 15px; }
    .ferr { display: flex; gap: 6px; align-items: flex-start; margin: -8px 2px 12px; font-size: 12.5px; font-weight: 600; color: #dc2626; line-height: 1.35; }
    .ferr ion-icon { font-size: 15px; flex: 0 0 15px; margin-top: 1px; }
    .ferr.sub { margin-top: -6px; }
    .fhint { margin: -8px 2px 12px; font-size: 12px; color: var(--tq-muted); }
    .fhint.roll { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; border-radius: 10px; background: #f1f5ff; color: #334155; }
    .fhint.roll button { border: 0; border-radius: 8px; padding: 6px 10px; background: var(--tq-blue); color: #fff; font: inherit; font-weight: 700; font-size: 12px; white-space: nowrap; }
    .formerr { display: flex; gap: 10px; align-items: flex-start; margin-top: 14px; padding: 12px 14px; border-radius: 12px; background: #fef2f2; border: 1px solid #fecaca; color: #b91c1c; font-size: 14px; font-weight: 600; line-height: 1.4; }
    .formerr ion-icon { font-size: 20px; flex: 0 0 20px; }
    ion-input.bad, ion-select.bad { --border-color: #dc2626; --highlight-color: #dc2626; }
    .grp { margin-bottom: 14px; }
    .gl { font-size: 13px; font-weight: 650; color: #334155; margin: 2px 2px 8px; }
    .ticks { max-height: 240px; overflow-y: auto; border: 1px solid var(--tq-border); border-radius: 12px; padding: 6px 10px; margin-bottom: 8px; background: #fff; }
    .tick { display: flex; align-items: center; gap: 10px; padding: 9px 2px; font-size: 14.5px; }
    .tick + .tick { border-top: 1px solid #f1f5f9; }
    .tick input { width: 20px; height: 20px; accent-color: var(--tq-blue); flex: 0 0 20px; }
    .muted { font-size: 12.5px; color: var(--tq-muted); padding: 4px 2px; }
    .bar { display: flex; justify-content: space-between; align-items: center; font-size: 13px; font-weight: 650; color: #334155; margin: 4px 2px 6px; }
    .link { background: none; border: 0; padding: 4px 6px; color: var(--tq-blue); font: inherit; font-weight: 700; font-size: 13px; }
    .link.red { color: #dc2626; }
    .cert { display: flex; align-items: center; gap: 8px; padding: 10px; border: 1px solid var(--tq-border); border-radius: 12px; margin-bottom: 8px; font-size: 14px; }
    .cert.new { border-style: dashed; }
    .cert small { color: var(--tq-muted); }
    .grow { flex: 1; min-width: 0; }
    .pickfile { display: flex; align-items: center; justify-content: center; gap: 6px; padding: 12px; border: 1.5px dashed var(--tq-border); border-radius: 12px; color: var(--tq-blue); font-weight: 650; font-size: 14px; }
  `,
})
export class ModuleFormPage {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private ui = inject(UiService);
  private nav = inject(NavController);
  private route = inject(ActivatedRoute);
  protected mod = findModule(this.route.snapshot.paramMap.get('key'));
  /** Set when editing an existing record (route m/:key/:id/edit). */
  protected editId = this.route.snapshot.paramMap.get('id');
  protected loadingItem = signal(!!this.editId);
  protected isAdmin = this.auth.user()?.role === 'SCHOOL_ADMIN';
  protected model: Record<string, any> = {};
  protected branches = signal<any[]>([]);
  protected branchId = this.auth.user()?.branchId || '';
  protected busy = signal(false);
  protected one = singular(this.mod);
  /** Staff: "teacher" or "office staff" depending on the category chosen. */
  protected oneNow() { return this.mod?.key === 'teachers' ? (this.model['staffCategory'] === 'OFFICE_STAFF' ? 'office staff' : 'teacher') : this.one; }
  private cdr = inject(ChangeDetectorRef);
  protected family = inject(FamilyService);
  /** Parents applying for leave pick their child; the applicant fields are filled in for them. */
  protected parentLeave = this.mod?.key === 'leaves' && this.auth.user()?.role === 'PARENT';
  protected fields: Field[] = (this.editId && this.mod?.editFields ? this.mod.editFields : this.mod?.fields || [])
    .filter((f) => !(this.parentLeave && (f.key === 'applicantType' || f.key === 'applicantId')));
  protected childId = '';
  protected refs = signal<Partial<Record<RefSource, any[]>>>({});
  /** Leave form ("Leave for"): students of the chosen class. null = loading. */
  protected classStudents = signal<any[] | null>(null);
  private formTick = signal(0); // bumps when the year / class changes so the lists below update
  protected yearClasses = computed(() => {
    this.formTick();
    const y = this.model['academicYearId'];
    return (this.refs()['classes'] || []).filter((c: any) => !y || !c.academicYearId || String(c.academicYearId) === String(y));
  });
  protected teacherLabel = (t: any) => REF_SOURCES.teachers.label(t);
  protected studentLabel = (st: any) => REF_SOURCES.students.label(st);
  protected clsLabel = (c: any) => REF_SOURCES.classes.label(c);

  setApplicantType(t: 'STUDENT' | 'STAFF') {
    this.model = { ...this.model, applicantType: t, applicantId: '', classId: '', academicYearId: '' };
    if (t === 'STUDENT') {
      const cur = (this.refs()['academic-years'] || []).find((y: any) => y.isCurrent);
      if (cur) this.model['academicYearId'] = cur._id; // current year pre-selected
    }
    this.classStudents.set(null);
    this.clearErr('applicantId');
    this.formTick.update((v) => v + 1);
  }
  pickYear() {
    this.model = { ...this.model, classId: '', applicantId: '' };
    this.formTick.update((v) => v + 1);
  }
  async pickClass() {
    this.model = { ...this.model, applicantId: '' };
    this.classStudents.set(null);
    const classId = this.model['classId'];
    if (!classId) return;
    try {
      const r = await this.api.get('/school/students', { classId, limit: 100 });
      if (this.model['classId'] === classId) this.classStudents.set((r.data.items || []).filter((x: any) => x.status !== 'ALUMNI'));
    } catch {
      this.classStudents.set([]);
    }
  }
  protected refLabel = (f: Field, o: any) => REF_SOURCES[f.ref!].label(o);
  protected refEmpty = (f: Field) => REF_SOURCES[f.ref!].empty;
  protected refEmptyOf = (src: RefSource) => REF_SOURCES[src].empty;
  /** What a pick-list saves: the record id, or e.g. the group's name. */
  protected refValue = (f: Field, o: any) => (REF_SOURCES[f.ref!].value ? REF_SOURCES[f.ref!].value!(o) : o._id);
  private namesSvc = inject(NamesService);
  private files = inject(FilesService);
  protected isTeacher = this.auth.user()?.role === 'TEACHER';
  /** Teachers apply for leave only for themselves (their own teacher profile). undefined = loading, null = not linked. */
  protected ownTeacher = signal<{ _id: string; name: string } | null | undefined>(undefined);

  /** Fields with showIf are shown only when they apply (e.g. Group for 11th / 12th). */
  protected visible(f: Field) {
    return !f.showIf || f.showIf(this.model);
  }
  protected className(id: any) {
    const c = (this.refs()['classes'] || []).find((x: any) => String(x._id) === String(id));
    return c ? REF_SOURCES.classes.label(c) : this.namesSvc.names()[String(id)] || '';
  }
  protected studentName(id: any) {
    const s = [...(this.classStudents() || []), ...(this.pickStudents() || [])].find((x: any) => String(x._id) === String(id));
    return s ? REF_SOURCES.students.label(s) : this.namesSvc.names()[String(id)] || '—';
  }

  // ---- class -> student (certificates, portfolio, extra curricular)
  async pickClassFor(f: Field) {
    this.model = { ...this.model, studentId: '' };
    this.clearErr(f.key);
    await this.loadClassStudents(this.model['classId']);
  }
  private async loadClassStudents(classId: string) {
    this.classStudents.set(null);
    if (!classId) return;
    try {
      const r = await this.api.get('/school/students', { classId, status: 'ACTIVE', limit: 100 });
      if (this.model['classId'] === classId) this.classStudents.set(r.data.items || []);
    } catch {
      this.classStudents.set([]);
    }
  }

  // ---- tick several students (parents: class -> students; bulk invoices: classes -> students)
  protected pickClassId = '';
  protected pickStudents = signal<any[] | null>(null);
  private pickLabels = new Map<string, string>();
  async loadPickStudents(classIds: string[]) {
    const ids = classIds.filter(Boolean);
    this.pickStudents.set(ids.length ? null : []);
    if (!ids.length) return;
    try {
      const lists = await Promise.all(ids.map((classId) => this.api.get('/school/students', { classId, status: 'ACTIVE', limit: 100 }).then((r) => r.data.items || [])));
      const all = lists.flat();
      for (const st of all) this.pickLabels.set(String(st._id), REF_SOURCES.students.label(st));
      this.pickStudents.set(all);
    } catch {
      this.pickStudents.set([]);
    }
  }
  /** Parents: a student already mapped to another parent cannot be picked (the server refuses it too). */
  protected takenByOther(key: string, st: any) {
    return this.mod?.key === 'parents' && !this.isPicked(key, st._id) && (st.parentIds || []).some((id: any) => String(id) !== String(this.editId || ''));
  }
  protected isPicked(key: string, id: string) {
    return (this.model[key] || []).map(String).includes(String(id));
  }
  togglePick(f: Field, id: string) {
    const cur: string[] = (this.model[f.key] || []).map(String);
    this.model = { ...this.model, [f.key]: cur.includes(String(id)) ? cur.filter((x) => x !== String(id)) : [...cur, String(id)] };
    this.clearErr(f.key);
  }
  protected pickedNames(key: string) {
    return (this.model[key] || []).map((id: string) => this.pickLabels.get(String(id)) || this.namesSvc.names()[String(id)] || '…').join(', ');
  }
  // ---- chips (e.g. weekdays), password, profile photo
  protected showPw = signal(false);
  toggleChip(f: Field, o: string) {
    const cur: string[] = this.model[f.key] || [];
    const next = cur.includes(o) ? cur.filter((x) => x !== o) : (f.options || []).filter((x) => x === o || cur.includes(x));
    this.model = { ...this.model, [f.key]: next };
    this.changed(f);
  }
  genPassword(f: Field) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const rnd = new Uint32Array(12); crypto.getRandomValues(rnd);
    const pw = Array.from(rnd, (n) => chars[n % chars.length]).join('') + '@' + (10 + (rnd[0] % 89));
    this.model = { ...this.model, [f.key]: pw }; this.showPw.set(true); this.changed(f);
  }
  /** Event photos: several at once, each resized (longest side 1280 px, JPEG) so it stays small. */
  async pickGallery(f: Field, ev: Event) {
    const input = ev.target as HTMLInputElement; const files = [...(input.files || [])]; input.value = '';
    const cur: string[] = this.model[f.key] || [];
    if (cur.length + files.length > 8) { this.ui.toast('Choose up to 8 photos.', 'danger'); return; }
    try {
      const shrink = (file: File) => new Promise<string>((ok, bad) => {
        const img = new Image(); const url = URL.createObjectURL(file);
        img.onload = () => { const k = Math.min(1, 1280 / Math.max(img.width, img.height)); const c = document.createElement('canvas');
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.78)); };
        img.onerror = () => bad(new Error('bad image')); img.src = url;
      });
      const added = await Promise.all(files.filter((x) => /^image\//.test(x.type)).map(shrink));
      this.model = { ...this.model, [f.key]: [...cur, ...added] }; this.changed(f); this.cdr.markForCheck();
    } catch { this.ui.toast('Could not read a photo. Try another one.', 'danger'); }
  }
  removeGallery(f: Field, i: number) { this.model = { ...this.model, [f.key]: (this.model[f.key] || []).filter((_: any, j: number) => j !== i) }; this.changed(f); }

  async pickPhoto(f: Field, ev: Event) {
    const input = ev.target as HTMLInputElement; const file = input.files?.[0]; input.value = '';
    if (!file) return;
    if (!/^image\/(png|jpe?g)$/.test(file.type)) return this.ui.toast('Choose a PNG or JPG photo.', 'danger');
    try {
      this.model = { ...this.model, [f.key]: await squarePhoto(file) };
      this.changed(f);
      this.cdr.markForCheck();
    } catch { this.ui.toast('Could not read this photo. Try another one.', 'danger'); }
  }

  toggleInvoiceClass(id: string) {
    const cur: string[] = (this.model['classIds'] || []).map(String);
    const next = cur.includes(String(id)) ? cur.filter((x) => x !== String(id)) : [...cur, String(id)];
    this.model = { ...this.model, classIds: next, studentIds: [] };
    this.clearErr('studentIds');
    this.loadPickStudents(next);
  }
  protected allPicked(f: Field) {
    const list = this.pickStudents() || [];
    return !!list.length && list.every((st) => this.isPicked(f.key, st._id));
  }
  pickAllStudents(f: Field) {
    this.model = { ...this.model, [f.key]: this.allPicked(f) ? [] : (this.pickStudents() || []).map((st) => String(st._id)) };
    this.clearErr(f.key);
  }

  // ---- homework: the subject teacher (or the class teacher) is assigned automatically, like the website
  protected autoTeacher() {
    const cls = (this.refs()['classes'] || []).find((c: any) => String(c._id) === String(this.model['classId']));
    const sub = (this.refs()['subjects'] || []).find((x: any) => String(x._id) === String(this.model['subjectId']));
    const id = sub?.teacherId || cls?.classTeacherId || '';
    const t = (this.refs()['teachers'] || []).find((x: any) => String(x._id) === String(id));
    const text = !this.model['classId'] ? 'Choose a class first.' : !id ? 'Assign a teacher to this class or subject first.' : t ? REF_SOURCES.teachers.label(t) : this.namesSvc.names()[String(id)] || 'Loading teacher…';
    return { id: id ? String(id) : '', text };
  }
  /** Subjects offered for homework / exams follow the chosen class. */
  protected refOptions(f: Field) {
    const list = this.refs()[f.ref!] || [];
    // Homework: only the subjects mapped to the chosen class (sheet 24 Dec #33)
    // Student bus stop: the stops of the chosen route
    // sheet 25 Dec #63: the new student's class / section — only the sections of the applied class
    if (f.key === 'enrollClassId' && this.model['appliedClass']) {
      const g = (x: any) => String(x || '').toLowerCase().replace(/\b(std|standard|grade|class)\b/g, '').replace(/(\d+)(st|nd|rd|th)\b/g, '$1').replace(/[^a-z0-9]/g, '');
      const want = g(this.model['appliedClass']);
      return list.filter((c: any) => g(c.name) === want);
    }
    if (f.ref === 'route-stops') { const r = list.find((x: any) => String(x._id) === String(this.model['transportRouteId'])); return (r?.stops || []).map((n: string) => ({ _id: n, name: n })); }
    if (f.ref === 'subjects' && this.mod?.key === 'homework') return this.model['classId'] ? list.filter((x: any) => String(x.classId?._id || x.classId || '') === String(this.model['classId'])) : [];
    return list;
  }

  // ---- teacher certificates
  protected savedCerts = signal<any[]>([]);
  protected newCerts = signal<{ name: string; institution: string; year?: number; fileName: string; contentType: string; fileBase64: string }[]>([]);
  async addCert(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) return this.ui.toast('Choose a PDF, JPG or PNG file.', 'danger');
    const used = this.newCerts().reduce((n, c) => n + c.fileBase64.length * 0.75, 0);
    if (file.size > 4 * 1024 * 1024 || used + file.size > 4 * 1024 * 1024) return this.ui.toast('Certificates must be 4 MB or less in total for one teacher.', 'danger');
    const v = await this.ui.form('Certificate details', [
      { name: 'name', label: 'Certificate name *', value: file.name.replace(/\.[^.]+$/, '') },
      { name: 'institution', label: 'Institution (optional)' },
      { name: 'year', label: 'Year (optional)', type: 'number' },
    ], 'Add', file.name);
    if (!v) return;
    if (!String(v['name'] || '').trim()) return this.ui.toast('Enter a certificate name.', 'danger');
    const year = v['year'] ? Number(v['year']) : undefined;
    if (year !== undefined && !(Number.isInteger(year) && year >= 1900 && year <= 2100)) return this.ui.toast('Enter a valid year, e.g. 2019.', 'danger');
    const fileBase64 = await new Promise<string>((resolve, reject) => {
      const rd = new FileReader();
      rd.onload = () => resolve(String(rd.result).split(',')[1] || '');
      rd.onerror = () => reject(rd.error);
      rd.readAsDataURL(file);
    });
    this.newCerts.update((l) => [...l, { name: String(v['name']).trim(), institution: String(v['institution'] || '').trim(), year, fileName: file.name, contentType: file.type, fileBase64 }]);
  }
  dropNewCert(i: number) {
    this.newCerts.update((l) => l.filter((_, j) => j !== i));
  }
  async openCert(c: any) {
    try {
      await this.files.downloadAndOpen(c.documentUrl || `/school/teachers/${this.editId}/certificates/${c.certificateId}/file`, c.fileName || 'certificate', c.name || 'Certificate');
    } catch (e) {
      this.ui.error(e);
    }
  }
  async removeCert(c: any, i: number) {
    if (!(await this.ui.confirm('Remove certificate?', `${c.name} will be deleted.`, 'Remove'))) return;
    try {
      await this.api.delete(`/school/teachers/${this.editId}/certificates/${c.certificateId || 'legacy-' + i}`);
      this.savedCerts.update((l) => l.filter((_, j) => j !== i));
      await this.ui.toast('Certificate removed', 'success');
    } catch (e) {
      this.ui.error(e);
    }
  }

  constructor() {
    // Load every pick-list this form needs (shown instantly from cache when available).
    const refFields = this.fields.flatMap((f) => (f.type === 'lines' ? f.sub || [] : [f])).filter((f) => f.type === 'ref' || f.type === 'multiref');
    const sources = new Set<RefSource>(refFields.map((f) => f.ref!));
    if (this.fields.some((f) => f.type === 'applicant') && !this.editId && !this.isTeacher) ['teachers', 'academic-years', 'classes'].forEach((x) => sources.add(x as RefSource));
    if (this.fields.some((f) => ['classStudent', 'studentsMulti', 'invoiceStudents'].includes(f.type))) sources.add('classes');
    if (this.fields.some((f) => f.type === 'teacherAuto')) ['classes', 'subjects', 'teachers'].forEach((x) => sources.add(x as RefSource));
    if (this.editId && this.fields.some((f) => ['classStudent', 'studentsMulti'].includes(f.type))) this.namesSvc.ensure(['students', 'classes']);
    if (this.isTeacher && this.mod?.key === 'leaves' && !this.editId) {
      this.model['applicantType'] = 'STAFF';
      this.model['leaveType'] = 'LEAVE';
      this.api.get('/school/my-teacher-profile').then((r) => this.ownTeacher.set(r.data.profile || null)).catch(() => this.ownTeacher.set(null));
    }
    if (this.mod?.key === 'leaves' && !this.editId && !this.model['leaveType']) this.model['leaveType'] = 'LEAVE'; // staff requests default to a normal leave
    for (const src of sources) {
      const q = { limit: 100, ...(REF_SOURCES[src].query || {}) };
      const cached = this.api.peek(REF_SOURCES[src].path, q);
      const keep = (items: any[]) => (REF_SOURCES[src].filter ? (items || []).filter(REF_SOURCES[src].filter!) : items || []);
      if (cached) this.refs.update((r) => ({ ...r, [src]: keep(cached.data.items) }));
      this.api.get(REF_SOURCES[src].path, q).then((r) => this.refs.update((x) => ({ ...x, [src]: keep(r.data.items) }))).catch(() => this.refs.update((x) => ({ ...x, [src]: x[src] || [] })));
    }
    if (this.parentLeave) {
      this.family.load().then((kids) => {
        if (kids.length === 1) this.childId = kids[0]._id;
      });
    }
    if (this.isAdmin) {
      this.api.get('/branches').then((r) => {
        this.branches.set(r.data.items || []);
        if (!this.branchId && r.data.items?.length) this.branchId = r.data.items[0]._id;
      }).catch(() => {});
    }
    for (const f of this.fields) if (f.type === 'checkbox') this.model[f.key] = false;
    for (const f of this.fields) if (f.type === 'lines' || f.type === 'multiref' || f.type === 'studentsMulti' || f.type === 'invoiceStudents' || f.type === 'chips') this.model[f.key] = [];
    if (this.mod?.defaults) Object.assign(this.model, this.mod.defaults);
    if (this.mod?.key === 'extra-sessions') Object.assign(this.model, { category: 'ACADEMIC', status: 'ACTIVE' });
    if (this.mod?.key === 'visitors') this.model['status'] = 'EXPECTED';
    if (this.mod?.key === 'groups') this.model['isActive'] = true;
    if (this.mod?.key === 'transport') this.model['billingType'] = 'MONTHLY';
    if (this.editId) this.loadItem();
    else {
      // Prefill from the link (e.g. AI teacher tools → "Post as notice"): only known text fields.
      const qp = this.route.snapshot.queryParamMap;
      for (const f of this.fields) if (qp.has(f.key) && ['text', 'textarea'].includes(f.type as string)) this.model[f.key] = String(qp.get(f.key) || '').slice(0, 3000);
      for (const f of this.fields) if (qp.has(f.key) && f.type === 'select' && f.options?.includes(String(qp.get(f.key)))) this.model[f.key] = String(qp.get(f.key));
      this.model = { ...this.model };
    }
  }

  /** Edit: fill the form from the saved record (dates as YYYY-MM-DD for the date inputs). */
  private async loadItem() {
    try {
      const r = await this.api.get(`/school/${this.mod!.path}/${this.editId}`);
      const raw = r.data.item || {};
      const it = this.mod!.toForm ? this.mod!.toForm(raw) : raw;
      if (this.fields.some((f) => f.type === 'certs')) this.savedCerts.set(raw.previousInstitutionCertificates || []);
      if (this.fields.some((f) => f.type === 'classStudent')) Object.assign(this.model, { classId: raw.classId?._id || raw.classId || '', studentId: raw.studentId?._id || raw.studentId || '' });
      const val = (f: Field, v: any) => (v === null || v === undefined ? (f.type === 'checkbox' ? false : '') : f.type === 'date' && typeof v === 'string' ? v.slice(0, 10)
        : f.type === 'time' ? normalizeTime(v) || '' : v && typeof v === 'object' && !Array.isArray(v) && v._id ? String(v._id) : v);
      for (const f of this.fields) {
        if (f.type === 'lines') this.model[f.key] = (it[f.key] || []).map((row: any) => Object.fromEntries((f.sub || []).map((c) => [c.key, val(c, row[c.key])])));
        else if (f.type === 'multiref' || f.type === 'studentsMulti' || f.type === 'chips') this.model[f.key] = (it[f.key] || []).map(String);
        else if (f.type === 'invoiceStudents') {
          this.model['classIds'] = (it['classIds'] || []).map(String);
          this.model[f.key] = (it[f.key] || []).map(String);
          if (this.model['classIds'].length) this.loadPickStudents(this.model['classIds']);
        }
        else if (f.type === 'datetime') this.model[f.key] = toLocalInput(it[f.key]);
        else if (f.type === 'classStudent' || f.type === 'certs' || f.type === 'teacherAuto') continue;
        else this.model[f.key] = val(f, it[f.key]);
      }
      if (this.fields.some((f) => f.type === 'applicant')) Object.assign(this.model, { applicantType: it.applicantType, applicantName: it.applicantName });
      this.model = { ...this.model };
      if (this.mod?.key === 'students') this.loadRolls();
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.loadingItem.set(false);
    }
  }

  protected errors = signal<Record<string, string>>({});
  protected formError = signal('');
  /** Students: which roll numbers are already used in the chosen class, and the next free one. */
  private classRolls = signal<{ id: string; rolls: { roll: string; name: string; id: string }[] } | null>(null);
  protected rollInfo = computed(() => {
    const c = this.classRolls();
    if (!c || this.mod?.key !== 'students') return null;
    const others = c.rolls.filter((r) => r.id !== this.editId);
    const nums = others.map((r) => Number(r.roll)).filter((n) => Number.isInteger(n) && n > 0);
    let next = 1;
    const used = new Set(nums);
    while (used.has(next)) next++;
    const text = others.length ? `${others.length} student(s) in this class. Next free roll no: ${next}` : 'No students in this class yet.';
    return { text, next: String(next) };
  });

  clearErr(key: string) {
    if (this.errors()[key]) this.errors.update((e) => { const n = { ...e }; delete n[key]; return n; });
    if (this.formError()) this.formError.set('');
  }

  /** A field changed: clear its message, and for students refresh the class's roll numbers. */
  changed(f: Field) {
    this.clearErr(f.key);
    const extra = this.mod?.compute?.(this.model);
    if (extra) { this.model = { ...this.model, ...extra }; Object.keys(extra).forEach((k) => this.clearErr(k)); }
    if (this.mod?.key === 'homework' && (f.key === 'classId' || f.key === 'subjectId')) {
      const sub = (this.refs()['subjects'] || []).find((x: any) => String(x._id) === String(this.model['subjectId']));
      if (f.key === 'classId' && sub?.classId && String(sub.classId) !== String(this.model['classId'])) this.model = { ...this.model, subjectId: '' };
      this.clearErr('assignedTeacherId');
    }
    if (this.mod?.key === 'students' && f.key === 'classId') this.loadRolls();
    if (this.mod?.key === 'students' && f.key === 'rollNo') this.checkRollNow();
  }

  useRoll(r: string) {
    this.model['rollNo'] = r;
    this.model = { ...this.model };
    this.clearErr('rollNo');
  }

  private async loadRolls() {
    const classId = this.model['classId'];
    if (!classId) return this.classRolls.set(null);
    try {
      const r = await this.api.get('/school/students', { classId, limit: 100 });
      const rolls = (r.data.items || []).filter((x: any) => x.rollNo && x.status !== 'ALUMNI').map((x: any) => ({ roll: String(x.rollNo).trim(), name: x.name, id: x._id }));
      this.classRolls.set({ id: classId, rolls });
      this.checkRollNow();
    } catch {
      this.classRolls.set(null);
    }
  }

  /** Instant message when the typed roll number is already taken in this class. */
  private checkRollNow() {
    const roll = String(this.model['rollNo'] ?? '').trim().toLowerCase();
    const c = this.classRolls();
    if (!roll || !c || c.id !== this.model['classId']) return;
    const taken = c.rolls.find((r) => r.id !== this.editId && r.roll.toLowerCase() === roll);
    if (taken) this.errors.update((e) => ({ ...e, rollNo: `Roll no ${this.model['rollNo']} is already given to ${taken.name} in this class.` }));
  }

  /** Checks every field (required, formats, dates in order, roll number free …). Returns true when all fine. */
  private validate(): boolean {
    const errs: Record<string, string> = {};
    for (const f of this.fields) {
      if (!this.visible(f)) continue;
      if (f.type === 'certs') continue;
      if (f.type === 'chips') { if (f.required && !(this.model[f.key] || []).length) errs[f.key] = `Choose at least one: ${f.label.toLowerCase()}.`; continue; }
      if (f.type === 'photo' || f.type === 'gallery') continue;
      if (f.type === 'password') {
        const v = String(this.model[f.key] || '');
        if (f.required && !this.editId && !v) errs[f.key] = 'Enter a password.';
        else if (v && v.length < 10) errs[f.key] = 'Password must be at least 10 characters.';
        continue;
      }
      if (f.type === 'multiref' || f.type === 'studentsMulti' || f.type === 'invoiceStudents') {
        if (f.required && !(this.model[f.key] || []).length) errs[f.key] = f.type === 'invoiceStudents' ? 'Tick at least one class and one student.' : f.type === 'studentsMulti' ? 'Select at least one student.' : `Choose at least one ${f.ref === 'classes' ? 'class' : 'item'}.`;
        continue;
      }
      if (f.type === 'classStudent') {
        if (!this.editId) { const m = !this.model['classId'] ? 'Choose the class.' : !this.model['studentId'] ? 'Choose the student.' : ''; if (m) errs[f.key] = m; }
        continue;
      }
      if (f.type === 'teacherAuto') {
        if (!this.autoTeacher().id) errs[f.key] = this.autoTeacher().text;
        continue;
      }
      if (f.type === 'lines') {
        (this.model[f.key] || []).forEach((row: any, i: number) => {
          for (const c of f.sub || []) {
            const m = checkField(c, row[c.key], row, f.sub);
            if (m) errs[f.key + i + c.key] = m;
          }
        });
        continue;
      }
      if (f.type === 'checkbox') continue;
      if (f.type === 'applicant') {
        if (this.editId) continue;
        if (this.isTeacher) { if (!this.ownTeacher()) errs[f.key] = 'Your teacher profile is not linked to this login.'; continue; }
        const t = this.model['applicantType'];
        const m = !t ? 'Choose Student or Staff.' : t === 'STAFF' ? (!this.model['applicantId'] ? 'Choose the staff member.' : '')
          : !this.model['academicYearId'] ? 'Choose the academic year.' : !this.model['classId'] ? 'Choose the class.' : !this.model['applicantId'] ? 'Choose the student.' : '';
        if (m) errs[f.key] = m;
        continue;
      }
      const m = checkField(f, this.model[f.key], this.model, this.fields);
      if (m) errs[f.key] = m;
    }
    if (this.mod?.key === 'exams') {
      const ids = (this.model['schedule'] || []).map((r: any) => r.subjectId).filter(Boolean);
      if (new Set(ids).size !== ids.length) errs['schedule0subjectId'] = 'The same subject is added twice.';
    }
    if (this.mod?.key === 'students' && !errs['rollNo']) {
      this.checkRollNow();
      if (this.errors()['rollNo']) errs['rollNo'] = this.errors()['rollNo'];
    }
    this.errors.set(errs);
    const n = Object.keys(errs).length;
    const cross = !n && this.mod?.validate ? this.mod.validate(this.model) : '';
    this.formError.set(n ? (n === 1 ? 'Please fix the field marked in red.' : `Please fix the ${n} fields marked in red.`) : cross);
    return !n && !cross;
  }

  /** Puts a server message (duplicate roll number, staff ID …) under the right field too. */
  private showServerError(e: any) {
    const msg = e?.message || 'Could not save.';
    this.formError.set(msg);
    const map: [RegExp, string][] = [[/roll number/i, 'rollNo'], [/admission number/i, 'admissionNo'], [/staff id/i, 'staffId'], [/driver phone/i, 'driverPhone'], [/phone/i, 'phone'],
      [/email/i, 'email'], [/period/i, 'period'], [/end time/i, 'endTime'], [/to date/i, 'toDate'], [/end date/i, 'endDate'], [/discount/i, 'discount'], [/date of birth/i, 'dob'], [/class .* already exists/i, 'name'], [/subject .* already exists/i, 'name']];
    const hit = map.find(([re, k]) => re.test(msg) && this.fields.some((f) => f.key === k));
    if (hit) this.errors.update((x) => ({ ...x, [hit[1]]: msg }));
  }

  addRow(f: Field) {
    this.model[f.key] = [...(this.model[f.key] || []), {}];
  }
  removeRow(f: Field, i: number) {
    this.model[f.key] = (this.model[f.key] || []).filter((_: any, j: number) => j !== i);
  }

  async save() {
    if (!this.mod) return;
    if (this.parentLeave && !this.childId) return this.ui.toast('Please choose your child', 'danger');
    if (!this.validate()) return;

    const body: Record<string, any> = {};
    if (this.parentLeave) Object.assign(body, { applicantType: 'STUDENT', applicantId: this.childId });
    for (const f of this.fields) {
      const v = this.model[f.key];
      if (!this.visible(f) || f.type === 'certs') continue;
      if (f.type === 'applicant') {
        if (!this.editId && this.isTeacher) Object.assign(body, { applicantType: 'STAFF', applicantId: this.ownTeacher()?._id });
        else if (!this.editId) Object.assign(body, { applicantType: this.model['applicantType'], applicantId: v });
        continue;
      }
      if (f.type === 'multiref' || f.type === 'studentsMulti' || f.type === 'chips') { body[f.key] = (v || []).map(String); continue; }
      if (f.type === 'datetime') { if (v) body[f.key] = new Date(v).toISOString(); else if (this.editId) body[f.key] = null; continue; }
      if (f.type === 'password') { if (v) body[f.key] = v; continue; }
      if (f.type === 'photo') { body[f.key] = v || ''; continue; }
      if (f.type === 'gallery') { body[f.key] = Array.isArray(v) ? v : []; continue; }
      if (f.type === 'invoiceStudents') { Object.assign(body, { classIds: this.model['classIds'] || [], studentIds: v || [] }); continue; }
      if (f.type === 'classStudent') { if (!this.editId) Object.assign(body, { classId: this.model['classId'], studentId: this.model['studentId'] }); continue; }
      if (f.type === 'teacherAuto') { body[f.key] = this.autoTeacher().id; continue; }
      if (f.type === 'time' && v) {
        body[f.key] = normalizeTime(v);
        continue;
      }
      if (f.type === 'lines') {
        body[f.key] = (v || []).map((row: any) =>
          Object.fromEntries((f.sub || []).filter((c) => row[c.key] !== undefined && row[c.key] !== '').map((c) => [c.key, c.type === 'number' ? Number(row[c.key]) : row[c.key]])));
        continue;
      }
      if (v === undefined || v === '') {
        if (this.editId && f.type !== 'checkbox') body[f.key] = null; // clearing a field while editing
        continue;
      }
      body[f.key] = f.type === 'number' ? Number(v) : v;
    }
    if (this.isAdmin && !this.editId) body['branchId'] = this.branchId;
    const certs = this.newCerts();
    if (!this.editId && this.fields.some((f) => f.type === 'certs')) body['teacherCertificates'] = certs;
    const send = this.mod.toBody ? this.mod.toBody({ ...body }, !!this.editId) : body;

    this.busy.set(true);
    try {
      let msg = 'Saved';
      if (this.editId) {
        await this.api.patch(`/school/${this.mod.path}/${this.editId}`, send);
        for (const c of certs) await this.api.post(`/school/teachers/${this.editId}/certificates`, c);
      } else {
        const r = await this.api.post(`/school/${this.mod.createPath || this.mod.path}`, send);
        if (this.mod.createPath && r?.message) msg = r.message;
      }
      await this.ui.toast(msg, 'success');
      this.nav.back();
    } catch (e) {
      this.showServerError(e);
    } finally {
      this.busy.set(false);
    }
  }
}

/** "2026-12-19T09:30" for a datetime-local box, from a saved ISO date (in the phone's time zone). */
function toLocalInput(v: any): string {
  if (!v) return '';
  const d = new Date(v); if (isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Crop to a centred square, 320×320 JPEG (well under the 200 KB limit). */
function squarePhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height), size = Math.min(320, side);
      const c = document.createElement('canvas'); c.width = size; c.height = size;
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff'; g.fillRect(0, 0, size, size);
      g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      let q = 0.85, out = c.toDataURL('image/jpeg', q);
      while (out.length * 0.75 > 190 * 1024 && q > 0.4) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
      resolve(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
    img.src = url;
  });
}
