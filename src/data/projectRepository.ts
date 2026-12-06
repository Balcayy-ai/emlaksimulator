import type { Project } from '../domain/types'
import { createSampleProject } from './sampleProject'

/**
 * Veri kaynağı sınırı. Bugün örnek veri; ileride Supabase / bigayrimenkul.tr admin paneli.
 * Sahne ve UI bu arayüzün arkasında ne olduğunu bilmez.
 */
export interface ProjectRepository {
  getProject(projectId: string): Promise<Project>
}

export class SampleProjectRepository implements ProjectRepository {
  async getProject(_projectId: string): Promise<Project> {
    return createSampleProject()
  }
}

export const projectRepository: ProjectRepository = new SampleProjectRepository()
