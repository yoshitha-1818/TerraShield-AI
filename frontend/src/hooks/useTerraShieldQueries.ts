import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  deleteAssessmentById,
  fetchAssessmentDetail,
  fetchAssessments,
  fetchBenchmark,
  fetchHealth,
  fetchModelsStatus,
  fetchOpenApiSummary,
  runInferenceUpload,
} from '../services/api';

export const QUERY_KEYS = {
  health: ['health'] as const,
  modelsStatus: ['models-status'] as const,
  benchmark: ['benchmark'] as const,
  assessments: ['assessments'] as const,
  assessmentDetail: (id: string) => ['assessment-detail', id] as const,
  openApiSummary: ['openapi-summary'] as const,
};

export function useHealthQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.health,
    queryFn: () => fetchHealth(),
    retry: 1,
    staleTime: 15_000,
  });
}

export function useModelsStatusQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.modelsStatus,
    queryFn: () => fetchModelsStatus(),
    retry: 1,
    staleTime: 30_000,
  });
}

export function useBenchmarkQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.benchmark,
    queryFn: () => fetchBenchmark(),
    retry: 1,
    staleTime: 5 * 60_000,
  });
}

export function useAssessmentsQuery(limit = 100) {
  return useQuery({
    queryKey: QUERY_KEYS.assessments,
    queryFn: () => fetchAssessments(limit),
    retry: 1,
    staleTime: 15_000,
  });
}

export function useAssessmentDetailQuery(assessmentId: string | undefined) {
  return useQuery({
    queryKey: QUERY_KEYS.assessmentDetail(assessmentId ?? ''),
    queryFn: () => fetchAssessmentDetail(assessmentId!),
    enabled: Boolean(assessmentId),
    retry: 1,
    staleTime: 60_000,
  });
}

export function useOpenApiSummaryQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.openApiSummary,
    queryFn: () => fetchOpenApiSummary(),
    retry: 1,
    staleTime: 5 * 60_000,
  });
}

export function useRunInferenceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: runInferenceUpload,
    onSuccess: (data) => {
      queryClient.setQueryData(QUERY_KEYS.assessmentDetail(data.assessment.id), data);
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.assessments });
    },
  });
}

export function useDeleteAssessmentMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (assessmentId: string) => deleteAssessmentById(assessmentId),
    onSuccess: (_, assessmentId) => {
      queryClient.removeQueries({ queryKey: QUERY_KEYS.assessmentDetail(assessmentId) });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.assessments });
    },
  });
}
